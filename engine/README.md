# BloodTree browser engine

`scripts/build-wasm.sh` builds this package with Blood 0.0.26. It stages the same source parser, analyzers, resolver, graph, and metrics code used by the native CLI. The browser entry point has no filesystem capability.

## WebAssembly interface

The host calls `__wasm_call_ctors()` once, uses `blood_alloc(size, 16)` for scratch and input, and pairs each allocation with `blood_free(pointer, size)`. A WebAssembly memory view must be refreshed after an operation that can grow memory.

- `bt_accept(address, length)` returns 1 for a supported candidate path. Paths are UTF-8, relative to the selected root, and use forward slashes.
- `bt_analyze(address, length)` consumes the byte format below. It returns 0 for a report, 1 for invalid input, and 2 for analysis errors.
- `env.bt_report(address, length)` receives the UTF-8 Blood report JSON. Decode or copy the memory inside this callback because Blood releases the bytes after the callback returns.
- `env.getentropy(address, length)` fills memory using browser randomness and returns 0.

The request consists of a length-prefixed repository name, a little-endian unsigned 32-bit skipped-file count, then consecutive pairs of length-prefixed relative path and file body until the end of the buffer. Each length prefix is a little-endian unsigned 32-bit byte count. File bodies are raw bytes.

## Minimal compatibility probe

From `engine/smoke`, run:

```sh
blood build smoke --target wasm32-unknown-unknown --emit cdylib -o smoke.wasm
node browser.mjs
```

Open `browser.html` in a browser and check for `PASS {"lines":2,"bytes":26}`.
