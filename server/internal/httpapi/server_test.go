package httpapi

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/arrobateh/dontpad-live-sync/server/internal/pad"
)

const testToken = "test-secret-write-token"

type testServer struct {
	server *httptest.Server
	store  *pad.Store
}

func newTestServer(t *testing.T, token string) testServer {
	t.Helper()
	store, err := pad.NewStore("", pad.DefaultMaxBytes)
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(NewServer(Config{Store: store, Hub: pad.NewHub(0), WriteToken: token, MaxBytes: pad.DefaultMaxBytes, KeepAlive: 10 * time.Millisecond}))
	t.Cleanup(srv.Close)
	return testServer{server: srv, store: store}
}

func request(t *testing.T, method, url, token string, body []byte) *http.Response {
	t.Helper()
	req, err := http.NewRequest(method, url, bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func readBody(t *testing.T, response *http.Response) []byte {
	t.Helper()
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}
	return body
}

func TestHealthAndGetEmptyAndFilled(t *testing.T) {
	fixture := newTestServer(t, testToken)
	response := request(t, http.MethodGet, fixture.server.URL+"/healthz", "", nil)
	if response.StatusCode != http.StatusOK || string(readBody(t, response)) != "{\"status\":\"ok\"}\n" {
		t.Fatal("healthz should return 200 and status ok")
	}
	response = request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson", "", nil)
	var got pad.Pad
	if response.StatusCode != http.StatusOK || json.Unmarshal(readBody(t, response), &got) != nil || got.Path != "lesson" || got.Content != "" || got.Version != 0 || got.UpdatedAt != 0 {
		t.Fatalf("unexpected empty pad response: %#v", got)
	}
	if _, err := fixture.store.Put("lesson", "print(1)", "python", nil, false); err != nil {
		t.Fatal(err)
	}
	response = request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson", "", nil)
	if err := json.Unmarshal(readBody(t, response), &got); err != nil || response.StatusCode != http.StatusOK || got.Content != "print(1)" || got.Version != 1 || got.LanguageID != "python" {
		t.Fatalf("unexpected filled pad response: %#v, %v", got, err)
	}
}

func TestPutAuthenticationAndUnconfiguredServer(t *testing.T) {
	fixture := newTestServer(t, testToken)
	body := []byte(`{"content":"hello"}`)
	for _, token := range []string{"", "wrong-token"} {
		response := request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/lesson", token, body)
		if response.StatusCode != http.StatusUnauthorized {
			t.Errorf("token %q: status = %d, want 401", token, response.StatusCode)
		}
		readBody(t, response)
	}
	unconfigured := newTestServer(t, "")
	response := request(t, http.MethodPut, unconfigured.server.URL+"/api/v1/pads/lesson", "", body)
	if response.StatusCode != http.StatusServiceUnavailable || !strings.Contains(string(readBody(t, response)), "server_not_configured") {
		t.Fatal("unconfigured server should fail closed with 503")
	}
}

func TestPutSuccessConflictAndForce(t *testing.T) {
	fixture := newTestServer(t, testToken)
	put := func(expected int64, force bool, content string) *http.Response {
		body, _ := json.Marshal(map[string]any{"content": content, "languageId": "go", "expectedVersion": expected, "force": force})
		return request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/lesson", testToken, body)
	}
	response := put(0, false, "v1")
	var result map[string]int64
	if response.StatusCode != http.StatusOK || json.Unmarshal(readBody(t, response), &result) != nil || result["version"] != 1 {
		t.Fatalf("PUT success failed: %#v", result)
	}
	response = put(0, false, "stale")
	body := readBody(t, response)
	if response.StatusCode != http.StatusConflict || !strings.Contains(string(body), `"currentVersion":1`) {
		t.Fatalf("expected 409 conflict, got %d: %s", response.StatusCode, body)
	}
	response = put(0, true, "forced")
	if response.StatusCode != http.StatusOK {
		t.Fatalf("force PUT status = %d: %s", response.StatusCode, readBody(t, response))
	}
}

func TestPutPayloadLimitAndInvalidPath(t *testing.T) {
	fixture := newTestServer(t, testToken)
	body, _ := json.Marshal(map[string]string{"content": strings.Repeat("x", pad.DefaultMaxBytes+1)})
	response := request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/large", testToken, body)
	if response.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized content status = %d, want 413", response.StatusCode)
	}
	readBody(t, response)
	for _, urlPath := range []string{"api", "bad%2Fpath"} {
		response = request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/"+urlPath, "", nil)
		if response.StatusCode != http.StatusBadRequest {
			t.Errorf("invalid path %q status = %d, want 400", urlPath, response.StatusCode)
		}
		readBody(t, response)
	}
}

func TestSSEReceivesLiveEventAfterPut(t *testing.T) {
	fixture := newTestServer(t, testToken)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson/events", nil)
	response, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK || response.Header.Get("Content-Type") != "text/event-stream; charset=utf-8" || response.Header.Get("X-Accel-Buffering") != "no" {
		t.Fatalf("unexpected SSE response: %d %#v", response.StatusCode, response.Header)
	}
	reader := bufio.NewReader(response.Body)
	readEvent := func() string {
		t.Helper()
		var data strings.Builder
		for {
			line, err := reader.ReadString('\n')
			if err != nil {
				t.Fatalf("read SSE event: %v", err)
			}
			data.WriteString(line)
			if line == "\n" {
				return data.String()
			}
		}
	}
	if initial := readEvent(); !strings.Contains(initial, `"version":0`) {
		t.Fatalf("missing initial SSE snapshot: %q", initial)
	}
	putBody := []byte(`{"content":"live update","expectedVersion":0}`)
	putResponse := request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/lesson", testToken, putBody)
	if putResponse.StatusCode != http.StatusOK {
		t.Fatalf("PUT failed: %s", readBody(t, putResponse))
	}
	readBody(t, putResponse)
	if update := readEvent(); !strings.Contains(update, `"content":"live update"`) || !strings.Contains(update, `"version":1`) {
		t.Fatalf("missing live SSE update: %q", update)
	}
}

func TestPageHTMLHasCSPAndDoesNotExposeToken(t *testing.T) {
	fixture := newTestServer(t, testToken)
	response := request(t, http.MethodGet, fixture.server.URL+"/class/lesson", "", nil)
	body := string(readBody(t, response))
	if response.StatusCode != http.StatusOK || !strings.Contains(body, `id="code"`) || !strings.Contains(body, "textContent") {
		t.Fatal("pad route should serve the read-only HTML page")
	}
	policy := response.Header.Get("Content-Security-Policy")
	if policy == "" || response.Header.Get("X-Content-Type-Options") != "nosniff" || response.Header.Get("X-Frame-Options") != "DENY" || response.Header.Get("Referrer-Policy") != "no-referrer" {
		t.Fatalf("security headers missing: %#v", response.Header)
	}
	if strings.Contains(body, testToken) || strings.Contains(policy, "unsafe-inline") {
		t.Fatal("HTML exposed the write token or CSP allows unsafe inline code")
	}
	parts := strings.SplitN(policy, "'nonce-", 2)
	if len(parts) != 2 {
		t.Fatalf("HTML CSP does not include a per-response nonce: %q", policy)
	}
	nonce := strings.SplitN(parts[1], "'", 2)[0]
	if !strings.Contains(body, `nonce="`+nonce+`"`) {
		t.Fatal("CSP nonce does not match HTML script/style nonce")
	}
}

func TestRootPageAndContentLengthBodyLimit(t *testing.T) {
	fixture := newTestServer(t, testToken)
	response := request(t, http.MethodGet, fixture.server.URL+"/", "", nil)
	if response.StatusCode != http.StatusOK || !strings.Contains(string(readBody(t, response)), "Abra o link") {
		t.Fatal("root should provide a simple landing page")
	}
	tooLarge := []byte(fmt.Sprintf(`{"content":%q}`, strings.Repeat("x", pad.DefaultMaxBytes+(16<<10)+1)))
	response = request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/body", testToken, tooLarge)
	if response.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("body over JSON allowance status = %d", response.StatusCode)
	}
	readBody(t, response)
}
