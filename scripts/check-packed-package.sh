#!/usr/bin/env bash
# Installs the packed package into an empty project, as a user's `bun add` does, and fails when the install prints a blocked postinstall or when Node and Bun cannot import and use it.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cd "$root"
bun run build >/dev/null
tarball=$(npm pack --silent --pack-destination "$work")

mkdir "$work/consumer"
cd "$work/consumer"
echo '{ "name": "consumer", "private": true, "type": "module" }' >package.json
bun add "$work/$tarball" 2>&1 | tee "$work/add.log"
if grep -qi "postinstall" "$work/add.log"; then
  echo "bun add printed a postinstall line" >&2
  exit 1
fi

cat >use.js <<'USE_JS'
import { confirm, latinLetter } from "@den-ai/yeah-no";
if (typeof confirm !== "function") throw new Error("confirm is not a function");
if (latinLetter("н") !== "y" || latinLetter("т") !== "n") throw new Error("н and т do not map to y and n");
console.log("imports and maps н to y");
USE_JS
node use.js
bun use.js
