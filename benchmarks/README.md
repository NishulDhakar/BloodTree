# BloodTree benchmarks

Measured on an Apple M2 with 8 GiB RAM running macOS 27.3, using the native release build from Blood 0.0.26. Each run scanned the local checkout and wrote a standalone HTML report. Elapsed times include program startup, scanning, analysis, and report output. Peak RSS is the largest value across the three runs.

| Checkout | Files | Internal edges | Cycle groups | Elapsed (s), three runs | Median (s) | Peak RSS |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| Axios v1.13.2 | 235 | 237 | 0 | 0.04, 0.01, 0.01 | 0.01 | 6.25 MiB |
| Flask 3.1.2 | 128 | 173 | 1 | 0.01, <0.01, <0.01 | <0.01 | 3.36 MiB |
| Blood v0.0.26 | 7,124 | 2,978 | 1 | 2.93, 1.74, 1.76 | 1.76 | 60.28 MiB |

The checkouts were [Axios `08b84b5`](https://github.com/axios/axios/tree/08b84b52d5835d0c7b81049c365c3d271ade8bff), [Flask `2c1b30d`](https://github.com/pallets/flask/tree/2c1b30d0503cfb064f1cb252e6614a06915a362a), and [Blood `5e39bf1`](https://github.com/anomalyco/blood/tree/5e39bf1df33b6f948a10ad29dc8060682bf0233d). Runs were consecutive with no manual filesystem cache flushing. macOS `time -l` reports wall time to hundredths of a second and maximum RSS in bytes. A reading of `0.00 s` is shown as `<0.01 s`. Axios runs each reported 6,553,600 bytes. Flask reported 3,522,560, 3,506,176, and 3,522,560 bytes. Blood reported 63,193,088, 63,209,472, and 63,111,168 bytes.

The scanner uses one bounded read per recognized source file and runs sequentially. Keeping a single worker makes filesystem load and peak memory easier to control. The elapsed times above include the cost of reading the same checkout sequentially.

## Reproduce on macOS

From the BloodTree checkout:

```sh
blood build
bench_dir="$(mktemp -d)"
git clone --depth 1 --branch v1.13.2 https://github.com/axios/axios.git "$bench_dir/axios"
git clone --depth 1 --branch 3.1.2 https://github.com/pallets/flask.git "$bench_dir/flask"
git clone --depth 1 --branch v0.0.26 https://github.com/anomalyco/blood.git "$bench_dir/blood"

for project in axios flask blood; do
  for run in 1 2 3; do
    /usr/bin/time -l ./bloodtree "$bench_dir/$project" \
      --output "$bench_dir/$project-report.html"
  done
done
```

On Linux, GNU `/usr/bin/time -v` reports elapsed time and peak RSS in KiB.

## Browser engine

Chrome on an Apple Silicon Mac, using the static build and folder picker. These are individual readings from a single test run. The timer covers the WASM analysis and JSON handoff, excluding file enumeration, file reads, initial module load, and rendering.

| Checkout | Files | Lines | Internal dependencies | Engine and JSON |
| --- | ---: | ---: | ---: | ---: |
| Axios `v1.13.2` | 235 | 73,117 | 237 | 18 ms |
| Flask `3.1.2` | 128 | 19,145 | 173 | 11 ms |
| Blood `v0.0.26` | 3,193 | 2,114,289 | 705 | 788 ms |

With the web build running locally, measure your checkouts with:

```sh
node web/tests/browser.mjs http://127.0.0.1:8765 /path/to/axios /path/to/flask /path/to/blood
```
