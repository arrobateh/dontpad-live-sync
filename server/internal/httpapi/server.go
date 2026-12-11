package httpapi

import (
	"crypto/rand"
	"embed"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/arrobateh/dontpad-live-sync/server/internal/pad"
)

//go:embed web/index.html web/execution-worker.js
var webFiles embed.FS

type Config struct {
	Store                  *pad.Store
	ExecutionAssets        fs.FS
	Hub                    *pad.Hub
	MaxBytes               int
	KeepAlive              time.Duration
	CreateRateLimitPerHour int
	CreateRateWindow       time.Duration
}

type Server struct {
	store           *pad.Store
	hub             *pad.Hub
	maxBytes        int
	keepAlive       time.Duration
	createLimit     int
	createWindow    time.Duration
	rateMu          sync.Mutex
	creationRates   map[string]creationRate
	handler         http.Handler
	executionAssets fs.FS
}

type creationRate struct {
	started time.Time
	count   int
}

func NewServer(config Config) *Server {
	maxBytes := config.MaxBytes
	if maxBytes <= 0 {
		maxBytes = pad.DefaultMaxBytes
	}
	hub := config.Hub
	if hub == nil {
		hub = pad.NewHub(0)
	}
	keepAlive := config.KeepAlive
	if keepAlive <= 0 {
		keepAlive = 25 * time.Second
	}
	createLimit := config.CreateRateLimitPerHour
	if createLimit <= 0 {
		createLimit = 10
	}
	createWindow := config.CreateRateWindow
	if createWindow <= 0 {
		createWindow = time.Hour
	}
	s := &Server{
		store:           config.Store,
		executionAssets: config.ExecutionAssets,
		hub:             hub,
		maxBytes:        maxBytes,
		keepAlive:       keepAlive,
		createLimit:     createLimit,
		createWindow:    createWindow,
		creationRates:   make(map[string]creationRate),
	}
	if s.store == nil {
		s.store, _ = pad.NewStore(pad.StoreOptions{MaxBytes: maxBytes})
	}
	s.handler = http.HandlerFunc(s.serveHTTP)
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) { s.handler.ServeHTTP(w, r) }

func (s *Server) serveHTTP(w http.ResponseWriter, r *http.Request) {
	setSecurityHeaders(w)
	switch {
	case strings.HasPrefix(r.URL.Path, executionPath):
		s.serveExecution(w, r)
	case r.URL.Path == "/healthz":
		if r.Method != http.MethodGet {
			methodNotAllowed(w)
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	case strings.HasPrefix(r.URL.Path, "/api/v1/pads/"):
		s.serveAPI(w, r)
	case r.URL.Path == "/":
		if r.Method != http.MethodGet {
			methodNotAllowed(w)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = io.WriteString(w, `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LivePad</title><body><main><h1>LivePad</h1><p>Abra o link do pad para visualizar o código ao vivo.</p></main></body></html>`)
	default:
		s.servePage(w, r)
	}
}

func (s *Server) serveAPI(w http.ResponseWriter, r *http.Request) {
	const prefix = "/api/v1/pads/"
	path := strings.TrimPrefix(r.URL.Path, prefix)
	events := strings.HasSuffix(path, "/events")
	if events {
		path = strings.TrimSuffix(path, "/events")
	}
	if strings.Contains(r.URL.EscapedPath(), "%") || pad.ValidatePath(path) != nil {
		writeError(w, http.StatusBadRequest, "invalid_path")
		return
	}
	if events {
		if r.Method != http.MethodGet {
			methodNotAllowed(w)
			return
		}
		s.serveEvents(w, r, path)
		return
	}
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, publicPad(s.store.Get(path)))
	case http.MethodPut:
		s.servePut(w, r, path)
	default:
		methodNotAllowed(w)
	}
}

func (s *Server) servePut(w http.ResponseWriter, r *http.Request, pagePath string) {
	limited := http.MaxBytesReader(w, r.Body, int64(s.maxBytes)+(16<<10))
	body, err := io.ReadAll(limited)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_json")
		return
	}
	if !json.Valid(body) {
		writeError(w, http.StatusBadRequest, "invalid_json")
		return
	}
	var input struct {
		Content         string `json:"content"`
		LanguageID      string `json:"languageId"`
		ExpectedVersion *int64 `json:"expectedVersion"`
		Force           bool   `json:"force"`
	}
	decoder := json.NewDecoder(strings.NewReader(string(body)))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&input); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json")
		return
	}
	if len([]byte(input.Content)) > s.maxBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large")
		return
	}

	if s.store.Get(pagePath).Version == 0 {
		if retryAfter, limited := s.limitCreation(clientIP(r)); limited {
			w.Header().Set("Retry-After", fmt.Sprintf("%d", int64(retryAfter.Seconds()+0.999)))
			writeError(w, http.StatusTooManyRequests, "rate_limited")
			return
		}
	}

	result, err := s.store.Put(pagePath, pad.PutInput{
		Content:         input.Content,
		LanguageID:      input.LanguageID,
		ExpectedVersion: input.ExpectedVersion,
		Force:           input.Force,
		WriteToken:      bearerToken(r.Header.Get("Authorization")),
	})
	if err != nil {
		var conflict *pad.ErrVersionConflict
		if errors.As(err, &conflict) {
			writeJSON(w, http.StatusConflict, map[string]any{"error": "version_conflict", "currentVersion": conflict.CurrentVersion})
			return
		}
		if errors.Is(err, pad.ErrUnauthorized) {
			writeError(w, http.StatusForbidden, "forbidden")
			return
		}
		if errors.Is(err, pad.ErrStorageFull) {
			writeError(w, http.StatusInsufficientStorage, "storage_limit_reached")
			return
		}
		if errors.Is(err, pad.ErrTooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, "payload_too_large")
			return
		}
		writeError(w, http.StatusBadRequest, "invalid_request")
		return
	}
	snapshot := result.Pad
	snapshot.WriteTokenHash = ""
	s.hub.Publish(snapshot)
	response := map[string]any{"version": result.Pad.Version, "updatedAt": result.Pad.UpdatedAt}
	status := http.StatusOK
	if result.Created {
		response["writeToken"] = result.IssuedWriteToken
		status = http.StatusCreated
	}
	writeJSON(w, status, response)
}

func (s *Server) limitCreation(ip string) (time.Duration, bool) {
	now := time.Now()
	s.rateMu.Lock()
	defer s.rateMu.Unlock()
	entry := s.creationRates[ip]
	if entry.started.IsZero() || now.Sub(entry.started) >= s.createWindow {
		entry = creationRate{started: now}
	}
	if entry.count >= s.createLimit {
		s.creationRates[ip] = entry
		return s.createWindow - now.Sub(entry.started), true
	}
	entry.count++
	s.creationRates[ip] = entry
	return 0, false
}

func clientIP(r *http.Request) string {
	if ip := strings.TrimSpace(r.Header.Get("CF-Connecting-IP")); ip != "" {
		return ip
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

func bearerToken(header string) string {
	parts := strings.Fields(header)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return ""
	}
	return parts[1]
}

type apiPad struct {
	Path       string `json:"path"`
	Content    string `json:"content"`
	Version    int64  `json:"version"`
	UpdatedAt  int64  `json:"updatedAt"`
	LanguageID string `json:"languageId"`
}

func publicPad(snapshot pad.Pad) apiPad {
	return apiPad{Path: snapshot.Path, Content: snapshot.Content, Version: snapshot.Version, UpdatedAt: snapshot.UpdatedAt, LanguageID: snapshot.LanguageID}
}

func (s *Server) serveEvents(w http.ResponseWriter, r *http.Request, pagePath string) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeError(w, http.StatusInternalServerError, "streaming_unavailable")
		return
	}
	updates, cancel := s.hub.Subscribe(pagePath)
	defer cancel()
	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	if err := writeSSE(w, publicPad(s.store.Get(pagePath))); err != nil {
		return
	}
	flusher.Flush()
	ticker := time.NewTicker(s.keepAlive)
	defer ticker.Stop()
	for {
		select {
		case <-r.Context().Done():
			return
		case snapshot, open := <-updates:
			if !open {
				return
			}
			if err := writeSSE(w, publicPad(snapshot)); err != nil {
				return
			}
			flusher.Flush()
		case <-ticker.C:
			if _, err := io.WriteString(w, ": keepalive\n\n"); err != nil {
				return
			}
			flusher.Flush()
		}
	}
}

func (s *Server) servePage(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		methodNotAllowed(w)
		return
	}
	pagePath := strings.TrimPrefix(r.URL.Path, "/")
	if strings.Contains(r.URL.EscapedPath(), "%") || pad.ValidatePath(pagePath) != nil {
		writeError(w, http.StatusBadRequest, "invalid_path")
		return
	}
	data, err := webFiles.ReadFile("web/index.html")
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error")
		return
	}
	nonceBytes := make([]byte, 18)
	if _, err := rand.Read(nonceBytes); err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error")
		return
	}
	nonce := base64.RawStdEncoding.EncodeToString(nonceBytes)
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; img-src 'self' data:; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
	if s.executionAssets != nil {
		w.Header().Set("Cross-Origin-Opener-Policy", "same-origin")
		w.Header().Set("Cross-Origin-Embedder-Policy", "require-corp")
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = io.WriteString(w, strings.NewReplacer(
		"{{LIVEPAD_NONCE}}", nonce,
		"{{LIVEPAD_EXECUTION}}", fmt.Sprint(s.executionAssets != nil),
	).Replace(string(data)))
}

func writeSSE(w io.Writer, snapshot apiPad) error {
	data, err := json.Marshal(snapshot)
	if err != nil {
		return fmt.Errorf("encode SSE snapshot: %w", err)
	}
	_, err = fmt.Fprintf(w, "event: pad\ndata: %s\n\n", data)
	return err
}

func setSecurityHeaders(w http.ResponseWriter) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src 'none'; style-src 'none'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeError(w http.ResponseWriter, status int, code string) {
	writeJSON(w, status, map[string]string{"error": code})
}

func methodNotAllowed(w http.ResponseWriter) {
	w.Header().Set("Allow", "GET, PUT")
	writeError(w, http.StatusMethodNotAllowed, "method_not_allowed")
}
