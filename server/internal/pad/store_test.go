package pad

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestValidatePath(t *testing.T) {
	valid := []string{"turma/aula-01", "A_b.c-9", "x/y/z"}
	for _, value := range valid {
		t.Run("valid_"+strings.ReplaceAll(value, "/", "_"), func(t *testing.T) {
			if err := ValidatePath(value); err != nil {
				t.Fatalf("ValidatePath(%q) error = %v", value, err)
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

func TestStoreOptimisticVersionConflictAndForce(t *testing.T) {
	store, err := NewStore("", DefaultMaxBytes)
	if err != nil {
		t.Fatal(err)
	}
	zero := int64(0)
	first, err := store.Put("class/lesson", "first", "go", &zero, false)
	if err != nil || first.Version != 1 {
		t.Fatalf("first Put = %#v, %v", first, err)
	}
	if _, err := store.Put("class/lesson", "stale", "go", &zero, false); err == nil {
		t.Fatal("expected version conflict")
	} else {
		var conflict *ErrVersionConflict
		if !errors.As(err, &conflict) || conflict.CurrentVersion != 1 {
			t.Fatalf("expected conflict at version 1, got %v", err)
		}
	}
	forced, err := store.Put("class/lesson", "forced", "go", &zero, true)
	if err != nil || forced.Version != 2 || forced.Content != "forced" {
		t.Fatalf("forced Put = %#v, %v", forced, err)
	}
}

func TestStoreEnforces64KiBUTF8Limit(t *testing.T) {
	store, err := NewStore("", DefaultMaxBytes)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Put("lesson", strings.Repeat("a", DefaultMaxBytes), "", nil, false); err != nil {
		t.Fatalf("64 KiB content rejected: %v", err)
	}
	if _, err := store.Put("too-large", strings.Repeat("a", DefaultMaxBytes+1), "", nil, false); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("expected ErrTooLarge, got %v", err)
	}
	if _, err := store.Put("utf8-size", strings.Repeat("é", DefaultMaxBytes/2+1), "", nil, false); !errors.Is(err, ErrTooLarge) {
		t.Fatalf("expected UTF-8 byte limit error, got %v", err)
	}
}

func TestStorePersistsAtomicallyUsingHashedPath(t *testing.T) {
	dir := t.TempDir()
	store, err := NewStore(dir, DefaultMaxBytes)
	if err != nil {
		t.Fatal(err)
	}
	want, err := store.Put("class/lesson", "persisted", "go", nil, false)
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
	reloaded, err := NewStore(dir, DefaultMaxBytes)
	if err != nil {
		t.Fatal(err)
	}
	if got := reloaded.Get("class/lesson"); got != want {
		t.Fatalf("reloaded pad = %#v, want %#v", got, want)
	}
}
