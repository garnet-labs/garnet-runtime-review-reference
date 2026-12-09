#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const canonicalDir = join(root, 'skills', 'garnet-runtime-review');
const devinPluginDir = join(root, 'plugins', 'devin');
const devinSkillDir = join(devinPluginDir, 'skills', 'garnet-runtime-review');

function walk(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = lstatSync(full);
    if (st.isSymbolicLink()) {
      throw new Error(`Symlink not allowed inside plugin/skill tree: ${relative(root, full)}`);
    }
    if (st.isDirectory()) {
      walk(full, base, out);
    } else {
      out.push(relative(base, full));
    }
  }
  return out.sort();
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

const canonicalFiles = walk(canonicalDir);
const devinSkillFiles = walk(devinSkillDir);

if (JSON.stringify(canonicalFiles) !== JSON.stringify(devinSkillFiles)) {
  throw new Error(
    `File list mismatch:\n  canonical: ${canonicalFiles.join(', ')}\n  devin:     ${devinSkillFiles.join(', ')}`
  );
}

for (const rel of canonicalFiles) {
  const a = sha256(join(canonicalDir, rel));
  const b = sha256(join(devinSkillDir, rel));
  if (a !== b) {
    throw new Error(`Content drift in ${rel}: ${a} !== ${b}`);
  }
}

const devinPluginFiles = walk(devinPluginDir);
const forbidden = ['plugin.json', '.mcp.json', 'mcp.json', 'hooks/hooks.json'];
for (const f of forbidden) {
  if (devinPluginFiles.includes(f)) {
    throw new Error(`Forbidden file in plugins/devin/: ${f}`);
  }
}

const manifest = JSON.parse(readFileSync(join(devinPluginDir, '.devin-plugin', 'plugin.json'), 'utf8'));
if (manifest.description.length < 60 || manifest.description.length > 130 || manifest.description.endsWith('.')) {
  throw new Error(`Invalid description length/punctuation (${manifest.description.length}): ${manifest.description}`);
}
if (manifest.mcpServers?.garnet?.url !== 'https://api.garnet.ai/api/v2/mcp') {
  throw new Error('Unexpected mcpServers.garnet.url');
}

console.log(
  `ok: ${canonicalFiles.length} skill files in byte parity; ${devinPluginFiles.length} total files in plugins/devin/ (no symlinks, no hooks, no shadow files)`
);
