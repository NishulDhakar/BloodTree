#!/bin/sh
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
blood_bin=${BLOOD:-blood}
case "$("$blood_bin" --version)" in
  'blood 0.0.26 '*) ;;
  *) echo 'Blood 0.0.26 is required' >&2; exit 1 ;;
esac
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
mkdir -p "$build/src" "$root/web/public"
cp "$root/engine/package.blood" "$build"
cp "$root/engine/package.lock" "$build"
cp "$root/engine/browser.blood" "$build/main.blood"
cp -R "$root/src/analyzers" "$build/src/"
for module in source resolver graph metrics; do
  cp "$root/src/$module.blood" "$build/src/"
done
(
  cd "$build"
  "$blood_bin" pkg fetch
  "$blood_bin" --db "$build/store" check
  "$blood_bin" --db "$build/store" build bloodtree-web --target wasm32-unknown-unknown --emit cdylib -o "$root/web/public/bloodtree.wasm"
)
