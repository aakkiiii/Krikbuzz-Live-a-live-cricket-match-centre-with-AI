import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const roots = ['backend', 'frontend', 'scripts'];
const sourceExtensions = new Set(['.js', '.mjs', '.cjs']);
const files = [];

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'coverage') continue;
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await collect(path);
    else if (sourceExtensions.has(path.slice(path.lastIndexOf('.')))) files.push(path);
  }
}

for (const root of roots) await collect(resolve(root));

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) process.exitCode = result.status ?? 1;
}

if (!process.exitCode) console.log(`Syntax check passed for ${files.length} JavaScript files.`);
