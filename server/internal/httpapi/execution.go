package httpapi

import (
	"io"
	"net/http"
	"strings"
)

const executionPath = "/assets/execution/"

func (s *Server) serveExecution(w http.ResponseWriter, r *http.Request) {
	if s.executionAssets == nil {
		http.NotFound(w, r)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed")
		return
	}

	name := strings.TrimPrefix(r.URL.Path, executionPath)
	if name == "worker.js" {
		data, err := webFiles.ReadFile("web/execution-worker.js")
		if err != nil {
			writeError(w, http.StatusInternalServerError, "internal_error")
			return
		}
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Cross-Origin-Embedder-Policy", "require-corp")
		w.Header().Set("Content-Security-Policy", "default-src 'none'; script-src blob: 'wasm-unsafe-eval'; connect-src 'none'; worker-src 'none'")
		if r.Method == http.MethodGet {
			_, _ = w.Write(data)
		}
		return
	}

	var contentType string
	switch name {
	case "pyodide.js", "pyodide.asm.js", "sql-wasm.js":
		contentType = "application/octet-stream"
	case "pyodide.asm.wasm", "sql-wasm.wasm":
		contentType = "application/wasm"
	case "pyodide-lock.json":
		contentType = "application/json"
	case "python_stdlib.zip":
		contentType = "application/zip"
	default:
		http.NotFound(w, r)
		return
	}
	asset, err := s.executionAssets.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer asset.Close()
	reader, ok := asset.(io.ReadSeeker)
	if !ok {
		writeError(w, http.StatusInternalServerError, "internal_error")
		return
	}
	info, err := asset.Stat()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal_error")
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Cache-Control", "public, no-cache")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	http.ServeContent(w, r, name, info.ModTime(), reader)
}
