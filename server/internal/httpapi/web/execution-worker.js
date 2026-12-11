/* global self, URL, Blob, Response, TextDecoder */

const outputLimit = 16000;
const resultLimit = 5;
const rowLimit = 100;
const columnLimit = 30;
const cellLimit = 400;
const tableTextLimit = 96000;
const send = self.postMessage.bind(self);
let language;
let database;
let python;
let flushPython;
const stdoutDecoder = new TextDecoder();
const stderrDecoder = new TextDecoder();
let output = '';
let truncated = false;

function importRuntime(...sources) {
  const urls = sources.map((source) =>
    URL.createObjectURL(new Blob([source], { type: 'text/javascript' })),
  );
  try {
    self.importScripts(...urls);
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

async function preparePython(files) {
  importRuntime(files['pyodide.js'], files['pyodide.asm.js']);
  const base = new URL('./', self.location.href);
  const stdlib = new URL('python_stdlib.zip', base).href;
  const wasm = new URL('pyodide.asm.wasm', base).href;
  const fetch = self.fetch;
  // Feed the loader from bytes delivered by the page. The worker CSP denies network access.
  self.fetch = async (url) => {
    if (String(url) === wasm) return new Response(files['pyodide.asm.wasm']);
    if (String(url) === stdlib) return new Response(files['python_stdlib.zip']);
    throw new Error('Acesso à rede indisponível.');
  };
  try {
    const runtime = await self.loadPyodide({
      indexURL: base.href,
      lockFileContents: await files['pyodide-lock.json'].text(),
      jsglobals: Object.create(null),
      enableRunUntilComplete: false,
      stdin: () => null,
    });
    runtime.setStdin({ stdin: readInput });
    runtime.setStdout({ write: captureStream(stdoutDecoder) });
    runtime.setStderr({ write: captureStream(stderrDecoder) });
    flushPython = runtime.runPython(
      'lambda out=__import__("sys").stdout, err=__import__("sys").stderr: (out.flush() or err.flush())',
    );
    return runtime;
  } finally {
    self.fetch = fetch;
  }
}

async function prepare(kind, files) {
  language = kind;
  if (kind === 'python') {
    python = await preparePython(files);
  } else {
    importRuntime(files['sql-wasm.js']);
    const sql = await self.initSqlJs({ wasmBinary: await files['sql-wasm.wasm'].arrayBuffer() });
    database = new sql.Database();
  }
}

function appendOutput(text) {
  const remaining = outputLimit - output.length;
  if (text.length > remaining) truncated = true;
  if (remaining > 0) output += text.slice(0, remaining);
}

function captureStream(decoder) {
  return (bytes) => {
    const limit = (outputLimit - output.length) * 4;
    if (bytes.length > limit) truncated = true;
    if (limit > 0) appendOutput(decoder.decode(bytes.subarray(0, limit), { stream: true }));
    return bytes.length;
  };
}

function readInput() {
  if (!self.crossOriginIsolated || typeof SharedArrayBuffer !== 'function') {
    appendOutput('\nA entrada interativa requer HTTPS e isolamento de origem no navegador.\n');
    return null;
  }

  // The first word is zero while waiting, then contains the UTF-8 byte count plus one.
  const offset = Int32Array.BYTES_PER_ELEMENT;
  const buffer = new SharedArrayBuffer(offset + 16384);
  const state = new Int32Array(buffer, 0, 1);
  send({ type: 'input', buffer, output });
  Atomics.wait(state, 0, 0);
  const length = Atomics.load(state, 0) - 1;
  if (output && !output.endsWith('\n')) appendOutput('\n');
  const bytes = new Uint8Array(buffer, offset, length).slice();
  return new TextDecoder().decode(bytes) + '\n';
}

function runPython(code) {
  try {
    python.runPython(code)?.destroy?.();
  } finally {
    flushPython();
    appendOutput(stdoutDecoder.decode());
    appendOutput(stderrDecoder.decode());
  }
}

function cellText(value) {
  if (value === null) return 'NULL';
  if (ArrayBuffer.isView(value)) return 'BLOB (' + value.byteLength + ' bytes)';
  const text = String(value);
  if (text.length <= cellLimit) return text;
  truncated = true;
  return text.slice(0, cellLimit) + '…';
}

function runSql(code, tables) {
  let remaining = tableTextLimit;
  for (const statement of database.iterateStatements(code)) {
    const names = statement.getColumnNames();
    const table = { columns: names.slice(0, columnLimit).map(cellText), rows: [] };
    const show = names.length > 0 && tables.length < resultLimit;
    if (show) tables.push(table);
    else if (names.length) truncated = true;
    if (names.length > columnLimit) truncated = true;

    try {
      while (statement.step()) {
        if (!show || table.rows.length >= rowLimit || remaining <= 0) {
          truncated = true;
          continue;
        }
        const values = statement.get(null, { useBigInt: true });
        const row = values.slice(0, columnLimit).map(cellText);
        remaining -= row.reduce((total, value) => total + value.length, 0);
        table.rows.push(row);
      }
    } catch (error) {
      statement.free();
      throw error;
    }
  }
}

self.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      await prepare(data.language, data.files);
      send({ type: 'ready' });
    } catch (error) {
      send({ type: 'unavailable', error: String(error).slice(0, outputLimit) });
    }
    return;
  }
  if (data.type !== 'run') return;

  output = '';
  truncated = false;
  const tables = [];
  let error = '';
  try {
    if (language === 'sql') runSql(data.code, tables);
    else runPython(data.code);
  } catch (cause) {
    error = String(cause).slice(0, outputLimit);
  }
  send({ type: 'result', output, tables, error, truncated });
};
