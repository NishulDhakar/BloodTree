# BloodTree

**Explore your codebase in your browser or from the command line.**

BloodTree maps local files, imports, and circular dependencies. Its [Blood](https://blood-lang.org) analysis engine runs as WebAssembly inside a browser worker. The native CLI uses the same analyzers and can export a standalone report.

![BloodTree browser app showing the Axios directory graph and explorer](docs/browser.png)

## Browser app

[Open BloodTree](https://bloodtree-psi.vercel.app).

Open the sample to try the graph, then choose **Open folder** or drop a project folder on the top bar. The explorer and inspector show the paths, incoming and outgoing dependencies, and circular groups. Switch between directory and file views, search by path, or filter by language.

To explore a public GitHub repository, enter its URL or `owner/repo` and select **Analyze GitHub**. For example, use `NishulDhakar/BloodTree`. The browser fetches the default branch at one commit directly from GitHub and runs the same local analysis. Private repositories require a local checkout. GitHub rate limits and file-list truncation can also require opening a local checkout.

For local folder imports, the browser reads source files locally. The worker applies Blood's path and language checks before reading candidate file contents. It skips common dependency, build, and cache directories, unrecognized extensions, invalid UTF-8, binary files with NUL bytes, and files over 2 MiB. The import is bounded to 20,000 candidate files and 96 MiB including paths and framing. Reports show skipped candidates. Browser imports use these fixed exclusions. The CLI also reads `.gitignore` and accepts custom excludes.

### Build and serve locally

With Blood 0.0.26, Clang 16 or newer, `wasm-ld`, and Node.js 22 or newer:

```sh
./scripts/build-wasm.sh
npm --prefix web ci
npm --prefix web run build
python3 -m http.server 8765 --bind 127.0.0.1 --directory web/dist
```

Open `http://127.0.0.1:8765`. On macOS, Homebrew's `lld` provides `wasm-ld`. Use `BLOOD` to select the Blood binary and `BLOOD_WASM_LD` to select the linker.

With Chrome installed, run the graph and import checks against the local server:

```sh
node web/tests/browser.mjs http://127.0.0.1:8765
BLOODTREE_TEST_GITHUB=1 node web/tests/browser.mjs http://127.0.0.1:8765
```

### Deploy on Vercel

Import the repository root into Vercel. The included configuration installs the locked web dependencies and serves `web/dist` as a static site. The build packages the checked-in WASM artifact. Regenerate that artifact with `scripts/build-wasm.sh` when changing the engine.

The ABI uses a length-prefixed byte buffer for the repository name, relative paths, and raw files. Blood owns parsing, analysis, and JSON serialization. The worker supplies browser entropy for Blood's secure maps and receives the JSON through an exported host callback. See [the WASM interface](engine/README.md).

## Install

Install the official [Blood 0.0.26 toolchain](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and Clang 16 or newer. The launch build was verified on Apple Silicon macOS. The official release page lists the available toolchain archives.

```sh
curl -fsSLO https://blood-lang.org/install.sh
sh install.sh --version 0.0.26
export PATH="$HOME/.blood/bin:$PATH"
blood --version
```

From this checkout, build and optionally install BloodTree on your PATH:

```sh
blood pkg fetch
blood build
mkdir -p "$HOME/.local/bin"
install -m 755 ./bloodtree "$HOME/.local/bin/bloodtree"
export PATH="$HOME/.local/bin:$PATH"
```

The first build fetches the pinned Blood packages. The compiled program uses the operating system's native libraries. The Blood toolchain is only needed to build it.

## Usage

```sh
bloodtree .
bloodtree ./my-project
bloodtree . --output report.html
bloodtree . --format json
bloodtree . --format json --output graph.json
bloodtree . --exclude dist --exclude 'test/fixtures/'
bloodtree . --help
bloodtree --version
```

HTML defaults to `bloodtree-report.html` in the current working directory. Open it in a modern browser. JSON defaults to stdout. Pass `--output` to write either format to a file.

Try the included [cycle example](examples/cycle) with `bloodtree examples/cycle`. In the report, select a file to see its imports and importers. Use **Cycles** to isolate circular groups. Drag to pan, scroll or use the zoom buttons to zoom, and use the Explorer to expand directories or search paths. Reports with more than 140 files open in directory view. Select a directory and choose **Explore files** to scope the file graph to that subtree.

![A circular dependency between two files in Blood's Git package, with incoming and outgoing relationships in the inspector](docs/circular-dependency.png)

## Analysis scope

| Language | Supported dependency discovery |
| --- | --- |
| JavaScript and TypeScript | Static imports, side-effect imports, re-exports, literal `require()`, and one-argument literal `import()`. Relative and repository-root paths resolve against scanned files, common extensions, index files, and JS-to-TS extension substitution. Bare specifiers are classified as external, including scoped package names. |
| Python | Direct imports, comma-separated imports, and `from` imports with aliases and parenthesized members. Relative imports start at the importing file's directory. Absolute imports search the repository root and `src/`. An import member is tried as a submodule before the module itself. |
| Blood | Qualified references can produce edges when a namespace prefix is declared by exactly one scanned file. Files sharing a namespace can contribute references, but that namespace cannot identify a unique target. External and unresolved Blood references are omitted because qualified names can also refer to local values, types, and other symbols. |
| Other recognized extensions | File, directory, size, and line metrics. |

The import analyzers use lexical scanning. Computed imports, escaped JavaScript specifiers, JavaScript regex literal disambiguation, Python backslash continuations, and language-specific parser edge cases are outside their scope. Resolution omits TypeScript aliases, bundler configuration, Node package entrypoints and exports, Python installation metadata and custom search paths, and compiler-level Blood symbol binding. Bare imports that do not match a supported local convention can include standard-library imports or missing modules as well as installed packages.

BloodTree applies root and nested `.gitignore` rules using Blood's `walk` package, along with user excludes and common build, dependency, and cache directory exclusions. It does not consult the Git index or apply global, parent, or repository metadata ignore rules. Files with unrecognized extensions are omitted. Known extensions are read as UTF-8, capped at 2 MiB per file, and skipped if unreadable or containing a NUL byte. Symlink entries are skipped, including symlinked ignore files. The scanner assumes the repository is stable during the scan.

## Source map

| What you want to inspect | Files |
| --- | --- |
| CLI entry point and filesystem scanning | [main.blood](main.blood), [CLI arguments](src/cli.blood), [filesystem scanner](src/scanner.blood) |
| File types and dependency extraction | [file types and line counts](src/source.blood), [JavaScript and TypeScript](src/analyzers/javascript.blood), [Python](src/analyzers/python.blood), [Blood](src/analyzers/blood.blood) |
| Dependency resolution and statistics | [resolver](src/resolver.blood), [graph and cycle detection](src/graph.blood), [metrics and JSON schema](src/metrics.blood) |
| Browser import and WASM interface | [folder picker and drag-and-drop](web/src/app.ts), [GitHub importer](web/src/github.ts), [worker](web/src/worker.ts), [Blood WASM entry point](engine/browser.blood), [ABI](engine/README.md) |
| Graph and page rendering | [shared Canvas report](src/report_ui.blood), [standalone report wrapper](src/report.blood), [web page](web/index.html), [web styles](web/app.css) |
| Builds and dependencies | [Blood version and dependencies](package.blood), [WASM build](scripts/build-wasm.sh), [web build](scripts/build-web.mjs), [Vercel configuration](vercel.json) |
| Examples and verification | [cycle sample](examples/cycle), [Blood tests](tests/integration_tests.blood), [WASM compatibility probe](engine/smoke), [browser tests](web/tests/browser.mjs) |

[web/public/bloodtree.wasm](web/public/bloodtree.wasm) is the generated module served by the static site. Its source is [engine/browser.blood](engine/browser.blood) and the shared [Blood analysis code](src). The [WASM build script](scripts/build-wasm.sh) regenerates it using the pinned [engine manifest](engine/package.blood) and [dependency lockfile](engine/package.lock).

Analysis reads files locally and never executes or uploads repository code. The exported report needs no server, database, or network connection.

## Benchmarks

See [measured performance and reproduction commands](benchmarks/README.md) for Axios, Flask, and the Blood compiler checkout.

## Contribute

Use Blood 0.0.26 and the official [Blood development skill](https://github.com/anomalyco/blood/blob/v0.0.26/skills/blood/SKILL.md). Keep parser changes focused on a documented convention, include a small fixture or regression test, and verify the generated report if a change affects the UI.

```sh
blood test
blood check
blood lint
blood build
```

[Demo plan and launch copy](docs/DEMO.md) · [MIT license](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md)
