#!/usr/bin/env bash
set -eu

if [[ $# -lt 1 || $# -gt 2 ]] || [[ "$1" != quiet && "$1" != side-effect ]]; then
  echo "Usage: bash $0 quiet|side-effect [example-repo-directory]" >&2
  exit 2
fi

example_dir=${2:-"$(dirname -- "$0")/../example"}
node --input-type=module - "$1" "$example_dir/package.json" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";

const [variant, manifest] = process.argv.slice(2);
const current = readFileSync(manifest, "utf8");
const base = '"dependencies": { "quiet-dep": "file:fixtures/quiet-dep/1.0.0" }';

if (!current.includes(base)) {
  console.error("Start each case on its own branch from the unchanged example on main.");
  process.exit(1);
}

const next = variant === "quiet"
  ? base.replace("1.0.0", "1.0.1")
  : base.replace(" }", ', "side-effect-dep": "file:fixtures/side-effect-dep" }');
writeFileSync(manifest, current.replace(base, next));
JS
