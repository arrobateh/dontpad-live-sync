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
	"testing/fstest"
	"time"

	"github.com/arrobateh/dontpad-live-sync/server/internal/pad"
)

type testServer struct {
	server *httptest.Server
	store  *pad.Store
}

func newTestServer(t *testing.T, _ string) testServer {
	return newTestServerWithConfig(t, pad.StoreOptions{}, Config{})
}

func newTestServerWithConfig(t *testing.T, options pad.StoreOptions, config Config) testServer {
	t.Helper()
	store, err := pad.NewStore(options)
	if err != nil {
		t.Fatal(err)
	}
	config.Store = store
	config.Hub = pad.NewHub(0)
	if config.MaxBytes == 0 {
		config.MaxBytes = pad.DefaultMaxBytes
	}
	if config.KeepAlive == 0 {
		config.KeepAlive = 10 * time.Millisecond
	}
	srv := httptest.NewServer(NewServer(config))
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
	fixture := newTestServer(t, "")
	response := request(t, http.MethodGet, fixture.server.URL+"/healthz", "", nil)
	if response.StatusCode != http.StatusOK || string(readBody(t, response)) != "{\"status\":\"ok\"}\n" {
		t.Fatal("healthz should return 200 and status ok")
	}
	response = request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson", "", nil)
	var got pad.Pad
	if response.StatusCode != http.StatusOK || json.Unmarshal(readBody(t, response), &got) != nil || got.Path != "lesson" || got.Content != "" || got.Version != 0 || got.UpdatedAt != 0 {
		t.Fatalf("unexpected empty pad response: %#v", got)
	}
	created := putJSON(t, fixture.server, "lesson", "", map[string]any{"content": "print(1)", "languageId": "python"})
	if created.StatusCode != http.StatusCreated {
		t.Fatalf("creation status = %d, want 201", created.StatusCode)
	}
	readBody(t, created)
	response = request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson", "", nil)
	body := readBody(t, response)
	if err := json.Unmarshal(body, &got); err != nil || response.StatusCode != http.StatusOK || got.Content != "print(1)" || got.Version != 1 || got.LanguageID != "python" {
		t.Fatalf("unexpected filled pad response: %#v, %v", got, err)
	}
	if strings.Contains(string(body), "writeToken") || strings.Contains(string(body), "writeTokenHash") {
		t.Fatalf("GET leaked write credentials: %s", body)
	}
}

func putJSON(t *testing.T, server *httptest.Server, path, token string, payload any) *http.Response {
	t.Helper()
	body, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	return request(t, http.MethodPut, server.URL+"/api/v1/pads/"+path, token, body)
}

func TestPutClaimFirstWriteThenAuthenticatedUpdate(t *testing.T) {
	fixture := newTestServer(t, "")
	response := putJSON(t, fixture.server, "lesson", "", map[string]any{"content": "v1", "languageId": "go", "expectedVersion": 0})
	var created map[string]any
	if response.StatusCode != http.StatusCreated || json.Unmarshal(readBody(t, response), &created) != nil {
		t.Fatalf("first PUT failed: %#v", created)
	}
	token, ok := created["writeToken"].(string)
	if !ok || len(token) != 64 || created["version"] != float64(1) {
		t.Fatalf("first PUT response missing one-time token: %#v", created)
	}

	response = putJSON(t, fixture.server, "lesson", token, map[string]any{"content": "v2", "languageId": "go", "expectedVersion": 1})
	var updated map[string]any
	if response.StatusCode != http.StatusOK || json.Unmarshal(readBody(t, response), &updated) != nil || updated["version"] != float64(2) {
		t.Fatalf("update PUT failed: %#v", updated)
	}
	if _, present := updated["writeToken"]; present {
		t.Fatalf("update response repeated writeToken: %#v", updated)
	}
}

func TestPutExistingPadRejectsMissingOrWrongTokenWith403(t *testing.T) {
	fixture := newTestServer(t, "")
	response := putJSON(t, fixture.server, "lesson", "", map[string]string{"content": "first"})
	body := readBody(t, response)
	var created map[string]any
	if response.StatusCode != http.StatusCreated || json.Unmarshal(body, &created) != nil {
		t.Fatalf("initial claim failed: status %d, body %s", response.StatusCode, body)
	}
	for _, token := range []string{"", "wrong-token"} {
		response = putJSON(t, fixture.server, "lesson", token, map[string]string{"content": "not allowed"})
		if response.StatusCode != http.StatusForbidden || !strings.Contains(string(readBody(t, response)), `"error":"forbidden"`) {
			t.Errorf("token %q: expected 403 forbidden", token)
		}
	}
}

func TestPutVersionConflictForceAndPayloadLimit(t *testing.T) {
	fixture := newTestServer(t, "")
	response := putJSON(t, fixture.server, "lesson", "", map[string]any{"content": "v1", "expectedVersion": 0})
	var result map[string]any
	if response.StatusCode != http.StatusCreated || json.Unmarshal(readBody(t, response), &result) != nil {
		t.Fatalf("initial PUT failed: %#v", result)
	}
	token := result["writeToken"].(string)
	response = putJSON(t, fixture.server, "lesson", token, map[string]any{"content": "stale", "expectedVersion": 0})
	body := readBody(t, response)
	if response.StatusCode != http.StatusConflict || !strings.Contains(string(body), `"currentVersion":1`) {
		t.Fatalf("expected 409 conflict, got %d: %s", response.StatusCode, body)
	}
	response = putJSON(t, fixture.server, "lesson", token, map[string]any{"content": "forced", "expectedVersion": 0, "force": true})
	if response.StatusCode != http.StatusOK {
		t.Fatalf("force PUT status = %d: %s", response.StatusCode, readBody(t, response))
	}
	readBody(t, response)

	tooLarge, _ := json.Marshal(map[string]string{"content": strings.Repeat("x", pad.DefaultMaxBytes+1)})
	response = request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/large", "", tooLarge)
	if response.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("oversized content status = %d, want 413", response.StatusCode)
	}
	readBody(t, response)
}

func TestMaxPadsReturns507(t *testing.T) {
	fixture := newTestServerWithConfig(t, pad.StoreOptions{MaxPads: 1}, Config{})
	response := putJSON(t, fixture.server, "one", "", map[string]string{"content": "one"})
	if response.StatusCode != http.StatusCreated {
		t.Fatalf("first pad status = %d", response.StatusCode)
	}
	readBody(t, response)
	response = putJSON(t, fixture.server, "two", "", map[string]string{"content": "two"})
	body := readBody(t, response)
	if response.StatusCode != http.StatusInsufficientStorage || !strings.Contains(string(body), `"error":"storage_limit_reached"`) {
		t.Fatalf("max pads response = %d %s", response.StatusCode, body)
	}
}

func TestCreateRateLimitReturns429WithRetryAfter(t *testing.T) {
	fixture := newTestServerWithConfig(t, pad.StoreOptions{}, Config{CreateRateLimitPerHour: 1, CreateRateWindow: time.Hour})
	response := putJSON(t, fixture.server, "one", "", map[string]string{"content": "one"})
	var created map[string]any
	if response.StatusCode != http.StatusCreated || json.Unmarshal(readBody(t, response), &created) != nil {
		t.Fatalf("first create failed: %#v", created)
	}
	response = putJSON(t, fixture.server, "one", created["writeToken"].(string), map[string]string{"content": "updated"})
	if response.StatusCode != http.StatusOK {
		t.Fatalf("existing pad update was rate limited: %d %s", response.StatusCode, readBody(t, response))
	}
	readBody(t, response)

	response = putJSON(t, fixture.server, "two", "", map[string]string{"content": "two"})
	body := readBody(t, response)
	if response.StatusCode != http.StatusTooManyRequests || response.Header.Get("Retry-After") == "" || !strings.Contains(string(body), `"error":"rate_limited"`) {
		t.Fatalf("second create = %d, Retry-After=%q, body=%s", response.StatusCode, response.Header.Get("Retry-After"), body)
	}
}

func TestGetAndSSENeverExposeWriteHashOrToken(t *testing.T) {
	fixture := newTestServer(t, "")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson/events", nil)
	response, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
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
	initial := readEvent()
	if strings.Contains(initial, "writeToken") || strings.Contains(initial, "writeTokenHash") {
		t.Fatalf("initial SSE leaked credentials: %s", initial)
	}
	putResponse := putJSON(t, fixture.server, "lesson", "", map[string]string{"content": "live update"})
	var created map[string]any
	if putResponse.StatusCode != http.StatusCreated || json.Unmarshal(readBody(t, putResponse), &created) != nil {
		t.Fatal("claim PUT failed")
	}
	token := created["writeToken"].(string)
	update := readEvent()
	if !strings.Contains(update, `"content":"live update"`) || strings.Contains(update, token) || strings.Contains(update, "writeToken") || strings.Contains(update, "writeTokenHash") {
		t.Fatalf("SSE update missing content or leaked credentials: %s", update)
	}

	getResponse := request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/lesson", "", nil)
	getBody := string(readBody(t, getResponse))
	if strings.Contains(getBody, token) || strings.Contains(getBody, "writeToken") || strings.Contains(getBody, "writeTokenHash") {
		t.Fatalf("GET leaked credentials: %s", getBody)
	}
}

func TestSSEReceivesUpdatesAndInvalidPathsAreRejected(t *testing.T) {
	fixture := newTestServer(t, "")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, fixture.server.URL+"/api/v1/pads/stream/events", nil)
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
	putResponse := putJSON(t, fixture.server, "stream", "", map[string]string{"content": "live update"})
	if putResponse.StatusCode != http.StatusCreated {
		t.Fatalf("PUT failed: %s", readBody(t, putResponse))
	}
	readBody(t, putResponse)
	if update := readEvent(); !strings.Contains(update, `"content":"live update"`) || !strings.Contains(update, `"version":1`) {
		t.Fatalf("missing live SSE update: %q", update)
	}

	for _, path := range []string{"api", "bad%2Fpath"} {
		invalid := request(t, http.MethodGet, fixture.server.URL+"/api/v1/pads/"+path, "", nil)
		if invalid.StatusCode != http.StatusBadRequest {
			t.Errorf("invalid path %q status = %d, want 400", path, invalid.StatusCode)
		}
		readBody(t, invalid)
	}
}

func TestPageHTMLHasCSPAndRoot(t *testing.T) {
	fixture := newTestServer(t, "")
	response := request(t, http.MethodGet, fixture.server.URL+"/class/lesson", "", nil)
	body := string(readBody(t, response))
	if response.StatusCode != http.StatusOK || !strings.Contains(body, `id="codeLines"`) || !strings.Contains(body, "textContent") {
		t.Fatal("pad route should serve the read-only HTML page")
	}
	if !strings.Contains(body, `data-execution="false"`) {
		t.Fatal("pad execution should be disabled without runtime assets")
	}
	if !strings.Contains(body, "copyWithTextarea") || !strings.Contains(body, "copy-buffer") {
		t.Fatal("pad HTML should include the CSP-safe clipboard copy fallback")
	}
	policy := response.Header.Get("Content-Security-Policy")
	if policy == "" || response.Header.Get("X-Content-Type-Options") != "nosniff" || response.Header.Get("X-Frame-Options") != "DENY" || response.Header.Get("Referrer-Policy") != "no-referrer" {
		t.Fatalf("security headers missing: %#v", response.Header)
	}
	if strings.Contains(body, "writeToken") || strings.Contains(policy, "unsafe-inline") {
		t.Fatal("HTML exposed a write token or CSP allows unsafe inline code")
	}
	parts := strings.SplitN(policy, "'nonce-", 2)
	if len(parts) != 2 {
		t.Fatalf("HTML CSP does not include a per-response nonce: %q", policy)
	}
	nonce := strings.SplitN(parts[1], "'", 2)[0]
	if !strings.Contains(body, `nonce="`+nonce+`"`) {
		t.Fatal("CSP nonce does not match HTML script/style nonce")
	}
	response = request(t, http.MethodGet, fixture.server.URL+"/", "", nil)
	if response.StatusCode != http.StatusOK || !strings.Contains(string(readBody(t, response)), "Abra o link") {
		t.Fatal("root should provide a simple landing page")
	}
}

func TestRootBodyLimit(t *testing.T) {
	fixture := newTestServer(t, "")
	tooLarge := []byte(fmt.Sprintf(`{"content":%q}`, strings.Repeat("x", pad.DefaultMaxBytes+(16<<10)+1)))
	response := request(t, http.MethodPut, fixture.server.URL+"/api/v1/pads/body", "", tooLarge)
	if response.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("body over JSON allowance status = %d", response.StatusCode)
	}
	readBody(t, response)
}

func TestExecutionAssetsAndWorkerPolicy(t *testing.T) {
	fixture := newTestServerWithConfig(t, pad.StoreOptions{}, Config{
		ExecutionAssets: fstest.MapFS{
			"sql-wasm.wasm": {Data: []byte("wasm bytes")},
			"hidden.txt":    {Data: []byte("unlisted")},
		},
	})
	url := fixture.server.URL
	page := request(t, http.MethodGet, url+"/lesson", "", nil)
	pageHTML := string(readBody(t, page))
	if !strings.Contains(pageHTML, `data-execution="true"`) {
		t.Fatal("pad execution should be enabled when runtime assets are configured")
	}
	if !strings.Contains(pageHTML, `<dialog`) || !strings.Contains(pageHTML, `id="executionPanel"`) || !strings.Contains(pageHTML, `id="closeExecution"`) || !strings.Contains(pageHTML, `id="stopCode"`) || !strings.Contains(pageHTML, `id="executionInputForm"`) {
		t.Fatal("pad HTML should provide the execution dialog with close, stop, and interactive input controls")
	}
	dialogStart := strings.Index(pageHTML, "<dialog")
	dialogEnd := strings.Index(pageHTML[dialogStart:], ">")
	if dialogStart < 0 || dialogEnd < 0 || strings.Contains(pageHTML[dialogStart:dialogStart+dialogEnd], " open") {
		t.Fatal("execution dialog must start closed")
	}
	if csp := page.Header.Get("Content-Security-Policy"); !strings.Contains(csp, "worker-src 'self'") || strings.Contains(csp, "wasm-unsafe-eval") {
		t.Fatalf("unexpected pad policy: %s", csp)
	}

	if page.Header.Get("Cross-Origin-Opener-Policy") != "same-origin" || page.Header.Get("Cross-Origin-Embedder-Policy") != "require-corp" {
		t.Fatal("pad page must enable shared memory for interactive Python input")
	}

	worker := request(t, http.MethodGet, url+executionPath+"worker.js", "", nil)
	body := readBody(t, worker)
	policy := worker.Header.Get("Content-Security-Policy")
	if worker.Header.Get("Cross-Origin-Embedder-Policy") != "require-corp" {
		t.Fatal("worker must preserve cross-origin isolation")
	}
	if worker.StatusCode != http.StatusOK || len(body) == 0 || !strings.Contains(policy, "connect-src 'none'") || !strings.Contains(policy, "worker-src 'none'") || !strings.Contains(policy, "'wasm-unsafe-eval'") || strings.Contains(policy, "'unsafe-eval'") {
		t.Fatalf("unexpected worker response: %d, policy %s", worker.StatusCode, policy)
	}

	runtime := request(t, http.MethodGet, url+executionPath+"sql-wasm.wasm", "", nil)
	if runtime.StatusCode != http.StatusOK || runtime.Header.Get("Content-Type") != "application/wasm" || string(readBody(t, runtime)) != "wasm bytes" {
		t.Fatal("configured runtime artifact should be served with its explicit MIME type")
	}
	unlisted := request(t, http.MethodGet, url+executionPath+"hidden.txt", "", nil)
	readBody(t, unlisted)
	if unlisted.StatusCode != http.StatusNotFound {
		t.Fatal("unlisted files must not be served")
	}
}
