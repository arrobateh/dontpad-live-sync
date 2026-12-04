package pad

import (
	"crypto/sha256"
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

const DefaultMaxBytes = 65536

var ErrTooLarge = errors.New("pad content exceeds the configured byte limit")

// ErrVersionConflict reports the current version when an optimistic write is stale.
type ErrVersionConflict struct {
	CurrentVersion int64
}

func (e *ErrVersionConflict) Error() string { return "pad version conflict" }

// Pad is the public snapshot and persistence representation of one live pad.
type Pad struct {
	Path       string `json:"path"`
	Content    string `json:"content"`
	Version    int64  `json:"version"`
	UpdatedAt  int64  `json:"updatedAt"`
	LanguageID string `json:"languageId"`
}

// Store is a concurrency-safe in-memory pad store with optional atomic disk persistence.
type Store struct {
	mu       sync.RWMutex
	pads     map[string]Pad
	dataDir  string
	maxBytes int
}

func NewStore(dataDir string, maxBytes int) (*Store, error) {
	if maxBytes <= 0 {
		maxBytes = DefaultMaxBytes
	}
	s := &Store{pads: make(map[string]Pad), dataDir: dataDir, maxBytes: maxBytes}
	if dataDir != "" {
		if err := os.MkdirAll(dataDir, 0o700); err != nil {
			return nil, fmt.Errorf("create data directory: %w", err)
		}
		if err := s.load(); err != nil {
			return nil, err
		}
	}
	return s, nil
}

func (s *Store) Get(pagePath string) Pad {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if current, ok := s.pads[pagePath]; ok {
		return current
	}
	return Pad{Path: pagePath, Content: "", Version: 0, UpdatedAt: 0}
}

func (s *Store) Put(pagePath, content, languageID string, expectedVersion *int64, force bool) (Pad, error) {
	if err := ValidatePath(pagePath); err != nil {
		return Pad{}, err
	}
	if !utf8.ValidString(content) {
		return Pad{}, fmt.Errorf("content must be valid UTF-8")
	}
	if len([]byte(content)) > s.maxBytes {
		return Pad{}, ErrTooLarge
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	current, exists := s.pads[pagePath]
	if !exists {
		current = Pad{Path: pagePath}
	}
	if expectedVersion != nil && *expectedVersion != current.Version && !force {
		return Pad{}, &ErrVersionConflict{CurrentVersion: current.Version}
	}
	next := Pad{
		Path:       pagePath,
		Content:    content,
		Version:    current.Version + 1,
		UpdatedAt:  time.Now().UnixMilli(),
		LanguageID: languageID,
	}
	if s.dataDir != "" {
		if err := s.persist(next); err != nil {
			return Pad{}, err
		}
	}
	s.pads[pagePath] = next
	return next, nil
}

func (s *Store) load() error {
	entries, err := os.ReadDir(s.dataDir)
	if err != nil {
		return fmt.Errorf("read data directory: %w", err)
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		filePath := filepath.Join(s.dataDir, entry.Name())
		data, err := os.ReadFile(filePath)
		if err != nil {
			return fmt.Errorf("read persisted pad: %w", err)
		}
		var value Pad
		if err := json.Unmarshal(data, &value); err != nil {
			return fmt.Errorf("decode persisted pad %q: %w", entry.Name(), err)
		}
		if err := ValidatePath(value.Path); err != nil {
			return fmt.Errorf("invalid persisted pad path in %q", entry.Name())
		}
		if entry.Name() != filenameFor(value.Path) || !utf8.ValidString(value.Content) || len(value.Content) > s.maxBytes {
			return fmt.Errorf("invalid persisted pad data in %q", entry.Name())
		}
		s.pads[value.Path] = value
	}
	return nil
}

func (s *Store) persist(value Pad) error {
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
