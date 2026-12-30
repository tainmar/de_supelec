// The server the tests start: `npm test` builds it first.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SERVER = path.join(ROOT, 'target/debug/server');

export function listening(server) {
  return new Promise((resolve, reject) => {
    server.once('error', (error) => reject(error.code === 'ENOENT'
      ? new Error('Missing target/debug/server. Run cargo build -p server before starting the tests.')
      : error));
    server.once('exit', (code) => reject(new Error('Server exited before listening, code ' + code)));
    server.stdout.on('data', (data) => { if (String(data).includes('listening')) resolve(); });
  });
}
