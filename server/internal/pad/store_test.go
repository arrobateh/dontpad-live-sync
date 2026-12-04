package pad

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestValidatePath(t *testing.T) {
	valid := []string{"turma/aula-01", "A_b.c-9", "x/y/z"}
	for _, value := range valid {
		t.Run("valid_"+strings.ReplaceAll(value, "/", "_"), func(t *testing.T) {
			if err := ValidatePath(value); err != nil {
				t.Errorf("ValidatePath(%q) error = %v", value, err)
			}
		})
	}
	invalid := []string{
		"", " aula", "aula ", "a b", "a//b", "../a", "a/.", "%2e", "a\\b", "a?b", "a#b",
		"api", "API/aula", "healthz", "assets/logo", "validate-turnstile", "policy-private",
		"x/file.json", "café", strings.Repeat("a", MaxPathLength+1), "a/b/c/d/e/f/g/h/i/j/k",
		"a\x00b", "a\u0085b",
	}
	for i, value := range invalid {
		t.Run("invalid_"+string(rune('A'+i)), func(t *testing.T) {
			if err := ValidatePath(value); err == nil {
				t.Errorf("ValidatePath(%q) expected error", value)
			}
		})
	}
}

func TestStoreClaimAndOptimisticVersionConflictAndForce(t *testing.T) {
	store, err := NewStore(StoreOptions{})
	if err != nil {
		t.Fatal(err)
	}
	zero := int64(0)
	first, err := store.Put("class/lesson", PutInput{Content: "first", LanguageID: "go", ExpectedVersion: &zero})
	if err != nil || !first.Created || first.Pad.Version != 1 || len(first.IssuedWriteToken) != 64 || first.Pad.WriteTokenHash == first.IssuedWriteToken {
		t.Fatalf("first Put = %#v, %v", first, err)
	}
	if _, err := store.Put("class/lesson", PutInput{Content: "unauthorized"}); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("missing write token error = %v, want ErrUnauthorized", err)
	}
	if _, err := store.Put("class/lesson", PutInput{Content: "wrong", WriteToken: "wrong-token"}); !errors.Is(err, ErrUnauthorized) {
		t.Fatalf("wrong write token error = %v, want ErrUnauthorized", err)
	}
	if _, err := store.Put("class/lesson", PutInput{Content: "stale", WriteToken: first.IssuedWriteToken, ExpectedVersion: &zero}); err == nil {
		t.Fatal("expected version conflict")
	} else {
		var conflict *ErrVersionConflict
		if !errors.As(err, &conflict) || conflict.CurrentVersion != 1 {
			t.Fatalf("expected conflict at version 1, got %v", err)
		}
	}
	forced, err := store.Put("class/lesson", PutInput{Content: "forced", WriteToken: first.IssuedWriteToken, ExpectedVersion: &zero, Force: true})
	if err != nil || forced.Created || forced.Pad.Version != 2 || forced.Pad.Content != "forced" || forced.IssuedWriteToken != "" {
		t.Fatalf("forced Put = %#v, %v", forced, err)
	}
}

func TestStoreEnforces64KiBUTF8Limit(t *testing.T) {
	store, err := NewStore(StoreOptions{})
	if err != nil {
		t.Fatal(err)
	}
	first, err := store.Put("lesson", PutInput{Content: strings.Repeat("a", DefaultMaxBytes)})
	if err != nil {
		t.Fatalf("64 KiB content rejected: %v", err)
	}
	if _, err := store.Put("too-large", PutInput{Content: strings.Repeat("a", DefaultMaxBytes+1)}); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("expected ErrTooLarge, got %v", err)
	}
	if _, err := store.Put("utf8-size", PutInput{Content: strings.Repeat("é", DefaultMaxBytes/2+1)}); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("expected UTF-8 byte limit error, got %v", err)
	}
	if first.Pad.Version != 1 {
		t.Fatalf("unexpected first version: %d", first.Pad.Version)
	}
}

func TestStorePersistsAtomicallyUsingHashedPath(t *testing.T) {
	dir := t.TempDir()
	store, err := NewStore(StoreOptions{DataDir: dir})
	if err != nil {
		t.Fatal(err)
	}
	want, err := store.Put("class/lesson", PutInput{Content: "persisted"})
	if err != nil {
		t.Fatal(err)
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 || entries[0].Name() == "class/lesson.json" || filepath.Base(entries[0].Name()) != entries[0].Name() {
		t.Fatalf("unexpected persistence files: %#v", entries)
	}
	reloaded, err := NewStore(StoreOptions{DataDir: dir})
	if err != nil {
		t.Fatal(err)
	}
	if got := reloaded.Get("class/lesson"); got != want.Pad {
		t.Fatalf("reloaded pad = %#v, want %#v", got, want.Pad)
	}
	updated, err := reloaded.Put("class/lesson", PutInput{Content: "updated", WriteToken: want.IssuedWriteToken})
	if err != nil || updated.Pad.Version != 2 {
		t.Fatalf("disk-loaded pad update = %#v, %v", updated, err)
	}
}

func TestStoreTTLExpirationRemovesDiskAndAllowsNewClaim(t *testing.T) {
	now := time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC)
	dir := t.TempDir()
	store, err := NewStore(StoreOptions{DataDir: dir, TTL: time.Hour, Now: func() time.Time { return now }})
	if err != nil {
		t.Fatal(err)
	}
	first, err := store.Put("lesson", PutInput{Content: "old"})
	if err != nil {
		t.Fatal(err)
	}
	filePath := filepath.Join(dir, filenameFor("lesson"))
	now = now.Add(time.Hour + time.Millisecond)
	if got := store.Get("lesson"); got.Version != 0 || got.Content != "" {
		t.Fatalf("expired Get = %#v, want empty", got)
	}
	if _, err := os.Stat(filePath); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expired pad file still exists: %v", err)
	}
	second, err := store.Put("lesson", PutInput{Content: "new"})
	if err != nil || !second.Created || second.Pad.Version != 1 || second.IssuedWriteToken == first.IssuedWriteToken {
		t.Fatalf("reclaimed pad = %#v, %v", second, err)
	}
}

func TestStoreCleanupExpiredScansDisk(t *testing.T) {
	now := time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC)
	dir := t.TempDir()
	store, err := NewStore(StoreOptions{DataDir: dir, TTL: time.Hour, Now: func() time.Time { return now }})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Put("lesson", PutInput{Content: "old"}); err != nil {
		t.Fatal(err)
	}
	now = now.Add(time.Hour + time.Millisecond)
	if removed := store.CleanupExpired(); removed != 1 {
		t.Fatalf("CleanupExpired() = %d, want 1", removed)
	}
	entries, err := os.ReadDir(dir)
	if err != nil || len(entries) != 0 {
		t.Fatalf("remaining files = %#v, err = %v", entries, err)
	}
}

func TestStoreMaxPadsAndMemoryCacheEviction(t *testing.T) {
	dir := t.TempDir()
	store, err := NewStore(StoreOptions{DataDir: dir, MaxPads: 3, MaxMemoryPads: 1})
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"one", "two", "three"} {
		if _, err := store.Put(path, PutInput{Content: path}); err != nil {
			t.Fatalf("Put(%q): %v", path, err)
		}
	}
	if len(store.pads) != 1 {
		t.Fatalf("in-memory cache has %d pads, want 1", len(store.pads))
	}
	if got := store.Get("one"); got.Content != "one" {
		t.Fatalf("evicted pad was not loaded from disk: %#v", got)
	}
	if len(store.pads) > 1 {
		t.Fatalf("cache grew beyond limit after disk read: %d", len(store.pads))
	}
	if _, err := store.Put("four", PutInput{Content: "four"}); !errors.Is(err, ErrStorageFull) {
		t.Fatalf("Put over MaxPads error = %v, want ErrStorageFull", err)
	}
}
