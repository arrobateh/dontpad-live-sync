package pad

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	DefaultMaxBytes      = 65536
	DefaultTTL           = 10 * 24 * time.Hour
	DefaultMaxPads       = 2000
	DefaultMaxMemoryPads = 200
	writeTokenBytes      = 32
)

var (
	ErrTooLarge     = errors.New("pad content exceeds the configured byte limit")
	ErrUnauthorized = errors.New("write token is invalid")
	ErrStorageFull  = errors.New("pad storage limit reached")
)

// ErrVersionConflict reports the current version when an optimistic write is stale.
type ErrVersionConflict struct {
	CurrentVersion int64
}

func (e *ErrVersionConflict) Error() string { return "pad version conflict" }

// Pad is the snapshot and persistence representation of one live pad.
type Pad struct {
	Path           string `json:"path"`
	Content        string `json:"content"`
	Version        int64  `json:"version"`
	UpdatedAt      int64  `json:"updatedAt"`
	LanguageID     string `json:"languageId"`
	WriteTokenHash string `json:"writeTokenHash,omitempty"`
}

// StoreOptions configures persistence, expiration, and in-memory capacity.
type StoreOptions struct {
	DataDir       string
	MaxBytes      int
	TTL           time.Duration
	MaxPads       int
	MaxMemoryPads int
	Now           func() time.Time
}

// Store is a concurrency-safe in-memory pad cache with optional disk persistence.
type Store struct {
	mu            sync.Mutex
	pads          map[string]Pad
	lastUsed      map[string]uint64
	useSequence   uint64
	dataDir       string
	maxBytes      int
	ttl           time.Duration
	maxPads       int
	maxMemoryPads int
	now           func() time.Time
}

// PutInput contains the content and concurrency/authentication controls for a write.
type PutInput struct {
	Content         string
	LanguageID      string
	ExpectedVersion *int64
	Force           bool
	WriteToken      string
}

// PutResult describes the persisted pad and a one-time-issued creation token.
type PutResult struct {
	Pad              Pad
	Created          bool
	IssuedWriteToken string
}

func NewStore(options StoreOptions) (*Store, error) {
	if options.MaxBytes <= 0 {
		options.MaxBytes = DefaultMaxBytes
	}
	if options.TTL <= 0 {
		options.TTL = DefaultTTL
	}
	if options.MaxPads <= 0 {
		options.MaxPads = DefaultMaxPads
	}
	if options.MaxMemoryPads <= 0 {
		options.MaxMemoryPads = DefaultMaxMemoryPads
	}
	if options.Now == nil {
		options.Now = time.Now
	}
	s := &Store{
		pads:          make(map[string]Pad),
		lastUsed:      make(map[string]uint64),
		dataDir:       options.DataDir,
		maxBytes:      options.MaxBytes,
		ttl:           options.TTL,
		maxPads:       options.MaxPads,
		maxMemoryPads: options.MaxMemoryPads,
		now:           options.Now,
	}
	if s.dataDir != "" {
		if err := os.MkdirAll(s.dataDir, 0o700); err != nil {
			return nil, fmt.Errorf("create data directory: %w", err)
		}
	}
	return s, nil
}

// Get returns an empty snapshot for a missing or expired pad.
func (s *Store) Get(pagePath string) Pad {
	s.mu.Lock()
	defer s.mu.Unlock()
	current, exists, err := s.getLocked(pagePath)
	if err != nil || !exists {
		return Pad{Path: pagePath, Content: "", Version: 0, UpdatedAt: 0}
	}
	return current
}

func (s *Store) Put(pagePath string, input PutInput) (PutResult, error) {
	if err := ValidatePath(pagePath); err != nil {
		return PutResult{}, err
	}
	if !utf8.ValidString(input.Content) {
		return PutResult{}, fmt.Errorf("content must be valid UTF-8")
	}
	if len([]byte(input.Content)) > s.maxBytes {
		return PutResult{}, ErrTooLarge
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	current, exists, err := s.getLocked(pagePath)
	if err != nil {
		return PutResult{}, err
	}
	if !exists {
		count, err := s.countActiveLocked()
		if err != nil {
			return PutResult{}, err
		}
		if count >= s.maxPads {
			return PutResult{}, ErrStorageFull
		}
		tokenBytes := make([]byte, writeTokenBytes)
		if _, err := rand.Read(tokenBytes); err != nil {
			return PutResult{}, fmt.Errorf("generate write token: %w", err)
		}
		token := hex.EncodeToString(tokenBytes)
		hash := sha256.Sum256([]byte(token))
		next := Pad{
			Path:           pagePath,
			Content:        input.Content,
			Version:        1,
			UpdatedAt:      s.now().UnixMilli(),
			LanguageID:     input.LanguageID,
			WriteTokenHash: hex.EncodeToString(hash[:]),
		}
		if err := s.persist(next); err != nil {
			return PutResult{}, err
		}
		s.cacheLocked(next)
		return PutResult{Pad: next, Created: true, IssuedWriteToken: token}, nil
	}

	if !validWriteToken(input.WriteToken, current.WriteTokenHash) {
		return PutResult{}, ErrUnauthorized
	}
	if input.ExpectedVersion != nil && *input.ExpectedVersion != current.Version && !input.Force {
		return PutResult{}, &ErrVersionConflict{CurrentVersion: current.Version}
	}
	next := Pad{
		Path:           pagePath,
		Content:        input.Content,
		Version:        current.Version + 1,
		UpdatedAt:      s.now().UnixMilli(),
		LanguageID:     input.LanguageID,
		WriteTokenHash: current.WriteTokenHash,
	}
	if err := s.persist(next); err != nil {
		return PutResult{}, err
	}
	s.cacheLocked(next)
	return PutResult{Pad: next}, nil
}

func validWriteToken(token, expectedHash string) bool {
	if token == "" || len(expectedHash) != sha256.Size*2 {
		return false
	}
	expected, err := hex.DecodeString(expectedHash)
	if err != nil || len(expected) != sha256.Size {
		return false
	}
	provided := sha256.Sum256([]byte(token))
	return subtle.ConstantTimeCompare(provided[:], expected) == 1
}

func (s *Store) getLocked(pagePath string) (Pad, bool, error) {
	if current, ok := s.pads[pagePath]; ok {
		if s.expired(current) {
			s.removeLocked(pagePath)
			return Pad{}, false, nil
		}
		s.touchLocked(pagePath)
		return current, true, nil
	}
	if s.dataDir == "" {
		return Pad{}, false, nil
	}
	filePath := filepath.Join(s.dataDir, filenameFor(pagePath))
	data, err := os.ReadFile(filePath)
	if errors.Is(err, os.ErrNotExist) {
		return Pad{}, false, nil
	}
	if err != nil {
		return Pad{}, false, fmt.Errorf("read persisted pad: %w", err)
	}
	var current Pad
	if err := json.Unmarshal(data, &current); err != nil {
		return Pad{}, false, fmt.Errorf("decode persisted pad: %w", err)
	}
	if current.Path != pagePath || s.expired(current) {
		if current.Path == pagePath {
			_ = os.Remove(filePath)
		}
		return Pad{}, false, nil
	}
	s.cacheLocked(current)
	return current, true, nil
}

func (s *Store) expired(value Pad) bool {
	return s.now().Sub(time.UnixMilli(value.UpdatedAt)) > s.ttl
}

func (s *Store) touchLocked(pagePath string) {
	s.useSequence++
	s.lastUsed[pagePath] = s.useSequence
}

func (s *Store) cacheLocked(value Pad) {
	s.pads[value.Path] = value
	s.touchLocked(value.Path)
	if s.dataDir == "" || len(s.pads) <= s.maxMemoryPads {
		return
	}
	var oldestPath string
	var oldest uint64
	for candidate, used := range s.lastUsed {
		if candidate == value.Path {
			continue
		}
		if oldestPath == "" || used < oldest {
			oldestPath, oldest = candidate, used
		}
	}
	if oldestPath != "" {
		delete(s.pads, oldestPath)
		delete(s.lastUsed, oldestPath)
	}
}

func (s *Store) removeLocked(pagePath string) {
	delete(s.pads, pagePath)
	delete(s.lastUsed, pagePath)
	if s.dataDir != "" {
		_ = os.Remove(filepath.Join(s.dataDir, filenameFor(pagePath)))
	}
}

func (s *Store) countActiveLocked() (int, error) {
	if s.dataDir == "" {
		for pagePath, value := range s.pads {
			if s.expired(value) {
				s.removeLocked(pagePath)
			}
		}
		return len(s.pads), nil
	}
	entries, err := os.ReadDir(s.dataDir)
	if err != nil {
		return 0, fmt.Errorf("read data directory: %w", err)
	}
	active := 0
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		path := filepath.Join(s.dataDir, entry.Name())
		data, err := os.ReadFile(path)
		if err != nil {
			return 0, fmt.Errorf("read persisted pad: %w", err)
		}
		var value Pad
		if err := json.Unmarshal(data, &value); err != nil {
			return 0, fmt.Errorf("decode persisted pad %q: %w", entry.Name(), err)
		}
		if s.expired(value) {
			_ = os.Remove(path)
			delete(s.pads, value.Path)
			delete(s.lastUsed, value.Path)
			continue
		}
		active++
	}
	return active, nil
}

// CleanupExpired removes expired pads from memory and persistent storage.
func (s *Store) CleanupExpired() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	removed := 0
	for pagePath, value := range s.pads {
		if s.expired(value) {
			s.removeLocked(pagePath)
			removed++
		}
	}
	if s.dataDir == "" {
		return removed
	}
	entries, err := os.ReadDir(s.dataDir)
	if err != nil {
		return removed
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		filePath := filepath.Join(s.dataDir, entry.Name())
		data, err := os.ReadFile(filePath)
		if err != nil {
			continue
		}
		var value Pad
		if err := json.Unmarshal(data, &value); err != nil || !s.expired(value) {
			continue
		}
		if err := os.Remove(filePath); err == nil {
			removed++
			delete(s.pads, value.Path)
			delete(s.lastUsed, value.Path)
		}
	}
	return removed
}

func (s *Store) persist(value Pad) error {
	if s.dataDir == "" {
		return nil
	}
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode pad: %w", err)
	}
	temp, err := os.CreateTemp(s.dataDir, ".livepad-*.tmp")
	if err != nil {
		return fmt.Errorf("create temporary pad file: %w", err)
	}
	tempName := temp.Name()
	defer os.Remove(tempName)
	if err := temp.Chmod(0o600); err != nil {
		temp.Close()
		return fmt.Errorf("set temporary pad permissions: %w", err)
	}
	if _, err := temp.Write(data); err != nil {
		temp.Close()
		return fmt.Errorf("write temporary pad file: %w", err)
	}
	if err := temp.Sync(); err != nil {
		temp.Close()
		return fmt.Errorf("sync temporary pad file: %w", err)
	}
	if err := temp.Close(); err != nil {
		return fmt.Errorf("close temporary pad file: %w", err)
	}
	if err := os.Rename(tempName, filepath.Join(s.dataDir, filenameFor(value.Path))); err != nil {
		return fmt.Errorf("atomically replace pad file: %w", err)
	}
	return nil
}

func filenameFor(pagePath string) string {
	sum := sha256.Sum256([]byte(pagePath))
	return hex.EncodeToString(sum[:]) + ".json"
}
