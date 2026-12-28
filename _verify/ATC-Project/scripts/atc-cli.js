import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const customerDir = path.join(rootDir, 'ATC-Customer-Website');
const adminDir = path.join(rootDir, 'ATC-Admin-Website');
const backendDir = path.join(rootDir, 'ATC-Backend');
const mlDir = path.join(backendDir, 'ml-service');
const testsDir = path.join(rootDir, 'tests');
const runtimeDir = path.join(backendDir, 'database', 'app-runtime');
const pidFile = path.join(runtimeDir, 'atc-dev-pids.json');

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function getVenvPython() {
  return isWin
    ? path.join(mlDir, '.venv', 'Scripts', 'python.exe')
    : path.join(mlDir, '.venv', 'bin', 'python');
}

function getSystemPython() {
  if (isWin) {
    const pyCheck = spawnSync('python', ['--version'], { stdio: 'ignore', shell: false });
    if (pyCheck.status === 0) return { cmd: 'python', prefixArgs: [] };
    const pyLauncher = spawnSync('py', ['-3.11', '--version'], { stdio: 'ignore', shell: false });
    if (pyLauncher.status === 0) return { cmd: 'py', prefixArgs: ['-3.11'] };
    throw new Error('Python 3.11+ was not found on PATH.');
  }
  for (const cand of ['python3.11', 'python3', 'python']) {
    const res = spawnSync(cand, ['--version'], { stdio: 'ignore', shell: false });
    if (res.status === 0) return { cmd: cand, prefixArgs: [] };
  }
  throw new Error('Python 3.11+ was not found on PATH.');
}

function quoteWinArg(arg) {
  return /[\s"&|<>^()]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg;
}

function runSync(cmd, args, cwd, extraEnv = {}) {
  const useShell = isWin && (cmd.endsWith('.cmd') || cmd.endsWith('.bat'));
  const res = useShell
    ? spawnSync(`${cmd} ${args.map(quoteWinArg).join(' ')}`, {
        cwd,
        stdio: 'inherit',
        shell: true,
        env: { ...process.env, ...extraEnv },
      })
    : spawnSync(cmd, args, {
        cwd,
        stdio: 'inherit',
        shell: false,
        env: { ...process.env, ...extraEnv },
      });
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')} in ${cwd}`);
  }
}

function copyEnvIfMissing(dir) {
  const envPath = path.join(dir, '.env');
  const examplePath = path.join(dir, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(examplePath)) {
    fs.copyFileSync(examplePath, envPath);
    console.log(`[setup] Created ${path.relative(rootDir, envPath)} from .env.example`);
  }
}

function ensureLocalDirs() {
  fs.mkdirSync(path.join(backendDir, 'database'), { recursive: true });
  fs.mkdirSync(runtimeDir, { recursive: true });
}

function setup() {
  console.log('=== ATC Source-Only Setup ===');
  ensureLocalDirs();
  for (const dir of [backendDir, customerDir, adminDir]) {
    copyEnvIfMissing(dir);
  }

  for (const dir of [backendDir, customerDir, adminDir, testsDir]) {
    console.log(`\n[setup] Installing npm packages in ${path.relative(rootDir, dir)}...`);
    runSync(npmCmd, ['install'], dir);
  }

  console.log('\n[setup] Building backend workspace packages & server...');
  runSync(npmCmd, ['run', 'build'], backendDir);

  const venvPy = getVenvPython();
  if (!fs.existsSync(venvPy)) {
    const sysPy = getSystemPython();
    console.log(`\n[setup] Creating Python venv in ${path.relative(rootDir, path.join(mlDir, '.venv'))}...`);
    runSync(sysPy.cmd, [...sysPy.prefixArgs, '-m', 'venv', '.venv'], mlDir);
  }

  console.log('\n[setup] Installing Python ML requirements...');
  const hasCudaGpu = spawnSync('nvidia-smi', [], { stdio: 'ignore', shell: false }).status === 0;
  if (!hasCudaGpu) {
    console.log('[setup] No NVIDIA CUDA GPU detected; installing CPU-optimized PyTorch wheel...');
    runSync(
      venvPy,
      ['-m', 'pip', 'install', '--quiet', 'torch==2.5.1', '--index-url', 'https://download.pytorch.org/whl/cpu'],
      mlDir,
    );
  }
  runSync(venvPy, ['-m', 'pip', 'install', '--quiet', '-r', 'requirements.txt'], mlDir);

  console.log('\n[setup] Initializing SQLite application database & sample trip data...');
  runSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      [
        "import { createDatabase, initializeDatabase } from './server/dist/db/connection.js';",
        "import { ensureDefaultUsers } from './server/dist/middleware/auth.js';",
        "import { ensureSampleTripData } from './server/dist/db/ensure-sample-data.js';",
        "import { ensureDefaultWorkflowState } from './server/dist/services/hybrid-workflow.service.js';",
        'const db = createDatabase();',
        'await initializeDatabase(db);',
        'await ensureDefaultUsers(db);',
        'await ensureSampleTripData(db);',
        'await ensureDefaultWorkflowState(db);',
        "console.log('Application SQLite database initialized cleanly.');",
        'process.exit(0);',
      ].join(' '),
    ],
    backendDir,
    { DATABASE_URL: path.join(backendDir, 'database', 'atc.db') },
  );

  console.log('\n[setup] Training local CPU dev LoRA notification checkpoint...');
  runSync(
    venvPy,
    ['scripts/train_notification_model.py', '--epochs', '2', '--output', 'data/checkpoints/dev-default'],
    mlDir,
  );

  console.log('\n=== ATC Setup Complete ===');
}

function buildAll() {
  for (const dir of [backendDir, customerDir, adminDir]) {
    console.log(`\n[build] Building ${path.relative(rootDir, dir)}...`);
    runSync(npmCmd, ['run', 'build'], dir);
  }
}

function typecheckAll() {
  console.log('\n[typecheck] Checking TypeScript across backend and frontends...');
  runSync(process.execPath, [path.join(backendDir, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', 'server/tsconfig.json', '--noEmit'], backendDir);
  runSync(npmCmd, ['run', 'typecheck'], customerDir);
  runSync(npmCmd, ['run', 'typecheck'], adminDir);
}

function spawnService(name, cmd, args, cwd, extraEnv = {}) {
  const useShell = isWin && (cmd.endsWith('.cmd') || cmd.endsWith('.bat'));
  const child = useShell
    ? spawn(`${cmd} ${args.map(quoteWinArg).join(' ')}`, {
        cwd,
        stdio: 'inherit',
        shell: true,
        env: { ...process.env, ...extraEnv },
      })
    : spawn(cmd, args, {
        cwd,
        stdio: 'inherit',
        shell: false,
        env: { ...process.env, ...extraEnv },
      });
  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

function backendEnv() {
  return {
    PORT: '3000',
    HOST: '127.0.0.1',
    DATABASE_URL: path.join(backendDir, 'database', 'atc.db'),
    ML_SERVICE_URL: 'http://127.0.0.1:8000',
    CORS_ORIGIN: 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174',
  };
}

async function waitHttp(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      // retry until healthy
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function savePidMap(entries) {
  ensureLocalDirs();
  fs.writeFileSync(pidFile, JSON.stringify(entries, null, 2), 'utf8');
}

function stopServices() {
  if (fs.existsSync(pidFile)) {
    try {
      const entries = JSON.parse(fs.readFileSync(pidFile, 'utf8'));
      for (const entry of entries) {
        if (!entry?.pid) continue;
        try {
          if (isWin) {
            spawnSync('taskkill.exe', ['/PID', String(entry.pid), '/T', '/F'], { stdio: 'ignore' });
          } else {
            process.kill(entry.pid, 'SIGTERM');
          }
          console.log(`[stop] Stopped ${entry.name} (PID ${entry.pid})`);
        } catch {
          // already exited
        }
      }
    } catch {
      // ignore malformed pid file
    }
    fs.rmSync(pidFile, { force: true });
  }

  for (const port of [8000, 3000, 5173, 5174]) {
    if (isWin) {
      const ps = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { taskkill.exe /PID $_.OwningProcess /T /F | Out-Null; Write-Output ('Freed port ${port} (PID ' + $_.OwningProcess + ')') }`,
        ],
        { encoding: 'utf8' },
      );
      if (ps.stdout?.trim()) console.log(ps.stdout.trim());
    } else {
      spawnSync('sh', ['-c', `fuser -k ${port}/tcp 2>/dev/null || true`], { stdio: 'ignore' });
    }
  }
  console.log('[stop] All ATC services stopped.');
}

async function startDev(verifyOnly = false) {
  ensureLocalDirs();
  copyEnvIfMissing(backendDir);
  copyEnvIfMissing(customerDir);
  copyEnvIfMissing(adminDir);

  const venvPy = getVenvPython();
  if (!fs.existsSync(venvPy)) {
    throw new Error('Python venv missing. Run `npm run setup` first.');
  }

  const tsxCli = path.join(backendDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const custVite = path.join(customerDir, 'node_modules', 'vite', 'bin', 'vite.js');
  const adminVite = path.join(adminDir, 'node_modules', 'vite', 'bin', 'vite.js');

  const mlProc = spawnService('ml-service', venvPy, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'], mlDir);
  const beProc = spawnService('backend', process.execPath, [tsxCli, 'src/index.ts'], path.join(backendDir, 'server'), backendEnv());
  const custProc = spawnService('customer', process.execPath, [custVite, '--port', '5173', '--strictPort', '--host'], customerDir);
  const adminProc = spawnService('admin', process.execPath, [adminVite, '--port', '5174', '--strictPort', '--host'], adminDir);

  const children = [
    { name: 'ml-service', pid: mlProc.pid, port: 8000, proc: mlProc },
    { name: 'backend', pid: beProc.pid, port: 3000, proc: beProc },
    { name: 'customer', pid: custProc.pid, port: 5173, proc: custProc },
    { name: 'admin', pid: adminProc.pid, port: 5174, proc: adminProc },
  ];
  savePidMap(children.map(({ name, pid, port }) => ({ name, pid, port })));

  const shutdown = () => {
    for (const c of children) {
      try {
        if (isWin && c.pid) {
          spawnSync('taskkill.exe', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
        } else {
          c.proc.kill('SIGTERM');
        }
      } catch {
        // ignore
      }
    }
    fs.rmSync(pidFile, { force: true });
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await Promise.all([
    waitHttp('http://127.0.0.1:8000/health'),
    waitHttp('http://127.0.0.1:3000/api/health'),
    waitHttp('http://localhost:5173/'),
    waitHttp('http://localhost:5174/login'),
  ]);

  console.log('\nATC Services Ready:');
  console.log('  Customer Website : http://localhost:5173');
  console.log('  Admin Website    : http://localhost:5174');
  console.log('  Backend API      : http://localhost:3000');
  console.log('  Python ML Service: http://localhost:8000');

  if (verifyOnly) {
    shutdown();
  }
}

function runAllTests() {
  console.log('\n[test] Running Customer Website unit tests...');
  runSync(npmCmd, ['test'], customerDir);

  console.log('\n[test] Running Admin Website unit tests...');
  runSync(npmCmd, ['test'], adminDir);

  console.log('\n[test] Running Backend, Agents, Verifiers, Scenarios, Integration & API E2E tests (isolated atc-test.db)...');
  runSync(npmCmd, ['test'], backendDir);

  console.log('\n[test] Running Python ML Service pytest suite...');
  runSync(getVenvPython(), ['-m', 'pytest', 'tests', '--cov=app', '--cov-report=term-missing', '-v'], mlDir);

  console.log('\n[test] Running Playwright Dual-Website Browser E2E tests...');
  runSync(isWin ? 'npx.cmd' : 'npx', ['playwright', 'test', '--reporter=list'], testsDir);

  console.log('\n=== ALL AUTOMATED TEST SUITES PASSED ===');
}

const cmd = process.argv[2] || 'dev';
const flags = new Set(process.argv.slice(3));

switch (cmd) {
  case 'setup':
    setup();
    break;
  case 'build':
    buildAll();
    break;
  case 'typecheck':
    typecheckAll();
    break;
  case 'dev':
    await startDev(flags.has('--verify'));
    break;
  case 'customer':
    runSync(npmCmd, ['run', 'dev'], customerDir);
    break;
  case 'admin':
    runSync(npmCmd, ['run', 'dev'], adminDir);
    break;
  case 'backend':
    ensureLocalDirs();
    copyEnvIfMissing(backendDir);
    runSync(
      process.execPath,
      [path.join(backendDir, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'src/index.ts'],
      path.join(backendDir, 'server'),
      backendEnv(),
    );
    break;
  case 'ml': {
    const venvPy = getVenvPython();
    if (!fs.existsSync(venvPy)) throw new Error('Python venv missing. Run `npm run setup` first.');
    runSync(venvPy, ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'], mlDir);
    break;
  }
  case 'test':
    runAllTests();
    break;
  case 'test:ml':
    runSync(getVenvPython(), ['-m', 'pytest', 'tests', '--cov=app', '--cov-report=term-missing', '-v'], mlDir);
    break;
  case 'test:e2e':
    runSync(isWin ? 'npx.cmd' : 'npx', ['playwright', 'test', '--reporter=list'], testsDir);
    break;
  case 'train:ml':
    runSync(
      getVenvPython(),
      ['scripts/train_notification_model.py', '--epochs', '2', '--output', 'data/checkpoints/dev-default'],
      mlDir,
    );
    break;
  case 'eval:ml':
    runSync(getVenvPython(), ['scripts/evaluate_models.py'], mlDir);
    break;
  case 'stop':
    stopServices();
    break;
  default:
    console.error(`Unknown command: ${cmd}`);
    process.exit(1);
}
