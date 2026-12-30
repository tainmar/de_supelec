// The server the tests start: `npm test` builds it first.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SERVER = path.join(ROOT, 'target/debug/server');

export async function listening(server) {
  const { promise, resolve, reject } = Promise.withResolvers();
  let output = '';
  const read = (data) => { output += data; if (output.includes('listening')) resolve(); };
  const failed = (error) => reject(error.code === 'ENOENT'
    ? new Error('Missing target/debug/server. Run cargo build -p server before starting the tests.')
    : error);
  const exited = (code) => reject(new Error('Server exited before listening, code ' + code));
  const timer = setTimeout(() => reject(new Error('Server still not listening after 30 s')), 30000);
  server.once('error', failed);
  server.once('exit', exited);
  server.stdout.on('data', read);
  try { await promise; }
  finally {
    clearTimeout(timer);
    server.off('error', failed);
    server.off('exit', exited);
    server.stdout.off('data', read);
  }
}
