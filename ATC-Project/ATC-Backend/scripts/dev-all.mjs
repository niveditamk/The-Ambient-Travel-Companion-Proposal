import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const mlPython = isWin
  ? path.join(rootDir, 'apps', 'ml-service', '.venv', 'Scripts', 'python.exe')
  : path.join(rootDir, 'apps', 'ml-service', '.venv', 'bin', 'python');

const services = [
  { name: 'SERVER:3000', cmd: npmCmd, args: ['run', 'dev:server'], cwd: rootDir },
  { name: 'CUSTOMER:5173', cmd: npmCmd, args: ['run', 'dev:customer'], cwd: rootDir },
  { name: 'ADMIN:5174', cmd: npmCmd, args: ['run', 'dev:admin'], cwd: rootDir },
  {
    name: 'ML:8000',
    cmd: mlPython,
    args: ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'],
    cwd: path.join(rootDir, 'apps', 'ml-service'),
  },
];

const children = [];

function shutdown(signal) {
  for (const child of children) {
    if (!child.killed) {
      try {
        child.kill(signal);
      } catch {
        // ignore child termination errors
      }
    }
  }
  process.exit(0);
}

for (const svc of services) {
  const child = spawn(svc.cmd, svc.args, {
    cwd: svc.cwd,
    env: process.env,
    shell: isWin && svc.cmd.endsWith('.cmd'),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);

  child.stdout?.on('data', (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line.trim()) process.stdout.write(`[${svc.name}] ${line}\n`);
    }
  });
  child.stderr?.on('data', (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line.trim()) process.stderr.write(`[${svc.name}] ${line}\n`);
    }
  });
  child.on('error', (err) => {
    process.stderr.write(`[${svc.name}] failed to start: ${err.message}\n`);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
