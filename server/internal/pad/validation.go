package pad

import (
	"fmt"
	"strings"
	"unicode/utf8"
)

const (
	MaxPathLength = 256
	MaxPathDepth  = 10
)

// ValidatePath validates a LivePad path without normalizing or trimming it.
func ValidatePath(pagePath string) error {
	if pagePath == "" {
		return fmt.Errorf("path must not be empty")
	}
	if !utf8.ValidString(pagePath) {
		return fmt.Errorf("path must be valid UTF-8")
	}
	if strings.TrimSpace(pagePath) != pagePath {
		return fmt.Errorf("path must not have surrounding whitespace")
	}
	if utf8.RuneCountInString(pagePath) > MaxPathLength {
		return fmt.Errorf("path exceeds %d characters", MaxPathLength)
	}
	if strings.ContainsAny(pagePath, "%\\?#") {
		return fmt.Errorf("path contains a forbidden character")
	}
	if strings.Contains(pagePath, "//") {
		return fmt.Errorf("path must not contain empty segments")
	}
	for _, r := range pagePath {
		if (r >= 0x00 && r <= 0x1f) || (r >= 0x7f && r <= 0x9f) {
			return fmt.Errorf("path contains a control character")
		}
	}

	segments := strings.Split(pagePath, "/")
	if len(segments) > MaxPathDepth {
		return fmt.Errorf("path exceeds %d segments", MaxPathDepth)
	}
	for _, segment := range segments {
		if segment == "" || segment == "." || segment == ".." {
			return fmt.Errorf("path contains an invalid segment")
		}
		for _, r := range segment {
			if !((r >= 'A' && r <= 'Z') || (r >= 'a' && r <= 'z') ||
				(r >= '0' && r <= '9') || r == '.' || r == '_' || r == '-') {
				return fmt.Errorf("path contains a disallowed character")
			}
		}
		if isReservedSegment(segment) {
			return fmt.Errorf("path contains a reserved segment")
		}
	}
	return nil
}

func isReservedSegment(segment string) bool {
	lower := strings.ToLower(segment)
	return lower == "api" || lower == "healthz" || lower == "assets" ||
		lower == "validate-turnstile" || strings.HasPrefix(lower, "policy-") ||
		strings.HasSuffix(lower, ".json")
}
