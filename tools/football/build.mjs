// Compiles crates/football for the browser: npm run football. The result is committed, so the page needs no build step;
// CI fails when it is not what the sources give.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

process.chdir(path.join(import.meta.dirname, '../..'));
const run = (program, ...args) => execFileSync(program, args, { stdio: 'inherit' });
run('rustup', 'target', 'add', 'wasm32-unknown-unknown');
run('cargo', 'build', '--locked', '--profile', 'wasm', '-p', 'football', '--target', 'wasm32-unknown-unknown');
const to = 'client/football/match.wasm';
fs.copyFileSync(path.join(process.env.CARGO_TARGET_DIR || 'target', 'wasm32-unknown-unknown/wasm/football.wasm'), to);
console.log(to, Math.round(fs.statSync(to).size / 1024), 'KB');
