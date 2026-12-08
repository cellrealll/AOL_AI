import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const python = join(root, 'backend', '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const vite = join(root, 'frontend/node_modules/vite/bin/vite.js');
const children = new Set();
let stopping = false;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

function launch(command, args, cwd) {
  const child = spawn(command, args, { cwd, stdio: 'inherit', windowsHide: true });
  children.add(child);
  child.on('error', error => { console.error(error.message); stop(1); });
  child.on('exit', code => { children.delete(child); if (!stopping) stop(code || 0); });
  return child;
}

async function healthy() {
  try {
    const response = await fetch('http://127.0.0.1:8000/api/health', { signal: AbortSignal.timeout(1500) });
    const body = await response.json();
    if (!response.ok || !body.models) return false;
    if (body.status !== 'ok') console.warn('AIR backend has model-loading warnings:', body.errors);
    return true;
  } catch { return false; }
}

try {
  if (!existsSync(vite)) throw new Error('Install frontend dependencies first: cd frontend && npm install');
  if (!(await healthy())) {
    if (!existsSync(python)) throw new Error('Create backend/.venv and install backend/requirements.txt first. See README.md.');
    console.log('Starting AIR backend on http://127.0.0.1:8000');
    launch(python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000'], join(root, 'backend'));
    let ready = false;
    for (let attempt = 0; attempt < 60 && !stopping; attempt++) {
      if (await healthy()) { ready = true; break; }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    if (stopping) process.exitCode = 1;
    else if (!ready) throw new Error('Backend did not become ready. Check the Python errors above.');
  } else {
    console.log('Using the AIR backend already running on port 8000.');
  }
  if (!stopping) {
    console.log('Starting frontend. Open http://localhost:5174 (Ctrl+C stops services started here).');
    launch(process.execPath, [vite, '--host', '127.0.0.1', '--port', '5174', '--strictPort'], join(root, 'frontend'));
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
