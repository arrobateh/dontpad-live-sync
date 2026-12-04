package main

import (
	"context"
	"errors"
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
	maxBytes := pad.DefaultMaxBytes
	if raw := os.Getenv("LIVEPAD_MAX_BYTES"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed <= 0 {
			log.Fatal("LIVEPAD_MAX_BYTES must be a positive integer")
		}
		maxBytes = parsed
	}
	store, err := pad.NewStore(os.Getenv("LIVEPAD_DATA_DIR"), maxBytes)
	if err != nil {
		log.Fatalf("initialize pad store: %v", err)
	}
	server := &http.Server{
		Addr:              envOr("LIVEPAD_ADDR", ":8080"),
		Handler:           httpapi.NewServer(httpapi.Config{Store: store, Hub: pad.NewHub(0), WriteToken: os.Getenv("LIVEPAD_WRITE_TOKEN"), MaxBytes: maxBytes}),
		ReadHeaderTimeout: 5 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	shutdown, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-shutdown.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			log.Printf("graceful shutdown failed: %v", err)
		}
	}()

	log.Printf("LivePad listening on %s", server.Addr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("HTTP server stopped: %v", err)
	}
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
