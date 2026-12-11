package main

import (
	"context"
	"errors"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/arrobateh/dontpad-live-sync/server/internal/httpapi"
	"github.com/arrobateh/dontpad-live-sync/server/internal/pad"
)

func main() {
	maxBytes := intEnv("LIVEPAD_MAX_BYTES", pad.DefaultMaxBytes)
	maxPads := intEnv("LIVEPAD_MAX_PADS", pad.DefaultMaxPads)
	maxMemoryPads := intEnv("LIVEPAD_MAX_MEMORY_PADS", pad.DefaultMaxMemoryPads)
	createRateLimit := intEnv("LIVEPAD_CREATE_RATE_LIMIT", 10)
	ttl, err := time.ParseDuration(envOr("LIVEPAD_PAD_TTL", "240h"))
	if err != nil || ttl <= 0 {
		log.Fatal("LIVEPAD_PAD_TTL must be a positive Go duration")
	}
	store, err := pad.NewStore(pad.StoreOptions{
		DataDir:       os.Getenv("LIVEPAD_DATA_DIR"),
		MaxBytes:      maxBytes,
		TTL:           ttl,
		MaxPads:       maxPads,
		MaxMemoryPads: maxMemoryPads,
	})
	if err != nil {
		log.Fatalf("initialize pad store: %v", err)
	}
	var executionAssets fs.FS
	if directory := os.Getenv("LIVEPAD_EXECUTION_DIR"); directory != "" {
		executionAssets = os.DirFS(directory)
	}
	server := &http.Server{
		Addr: envOr("LIVEPAD_ADDR", ":8080"),
		Handler: httpapi.NewServer(httpapi.Config{
			Store:                  store,
			Hub:                    pad.NewHub(0),
			MaxBytes:               maxBytes,
			CreateRateLimitPerHour: createRateLimit,
			ExecutionAssets:        executionAssets,
		}),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	shutdown, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	cleanupDone := make(chan struct{})
	go func() {
		defer close(cleanupDone)
		ticker := time.NewTicker(time.Hour)
		defer ticker.Stop()
		for {
			select {
			case <-shutdown.Done():
				return
			case <-ticker.C:
				store.CleanupExpired()
			}
		}
	}()
	go func() {
		<-shutdown.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			log.Printf("graceful shutdown failed: %v", err)
		}
		<-cleanupDone
	}()

	log.Printf("LivePad listening on %s", server.Addr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("HTTP server stopped: %v", err)
	}
}

func intEnv(key string, fallback int) int {
	if raw := os.Getenv(key); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed <= 0 {
			log.Fatalf("%s must be a positive integer", key)
		}
		return parsed
	}
	return fallback
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
