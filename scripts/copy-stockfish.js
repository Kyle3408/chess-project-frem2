// scripts/copy-stockfish.js
// Copies the single-threaded Stockfish build from node_modules/stockfish into
// public/stockfish/ as stockfish.js + stockfish.wasm (same base name, which the
// engine loader expects). Runs automatically after `npm install`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'node_modules', 'stockfish', 'src');
const outDir = path.join(root, 'public', 'stockfish');

if (!fs.existsSync(srcDir)) {
  console.warn('[copy-stockfish] node_modules/stockfish/src not found - run "npm install" first.');
  process.exit(0);
}

const files = fs.readdirSync(srcDir);
const isJs = (f) => f.endsWith('.js');

// Prefer the small single-threaded build (needs no special server headers).
const jsFile =
  files.find((f) => isJs(f) && f.includes('lite-single')) ||
  files.find((f) => isJs(f) && f.includes('single')) ||
  files.find((f) => isJs(f) && f.startsWith('stockfish'));

if (!jsFile) {
  console.error('[copy-stockfish] No Stockfish .js build found in', srcDir);
  process.exit(1);
}

const wasmFile = jsFile.replace(/\.js$/, '.wasm');
if (!files.includes(wasmFile)) {
  console.error(`[copy-stockfish] Expected ${wasmFile} next to ${jsFile} but it was not found.`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(path.join(srcDir, jsFile), path.join(outDir, 'stockfish.js'));
fs.copyFileSync(path.join(srcDir, wasmFile), path.join(outDir, 'stockfish.wasm'));
console.log(`[copy-stockfish] Copied ${jsFile} -> public/stockfish/stockfish.js (+ .wasm)`);
