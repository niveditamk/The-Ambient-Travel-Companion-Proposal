param(
  [switch]$SkipPythonInstall,
  [switch]$SkipNodeInstall
)

$ErrorActionPreference = "Stop"
$projRoot = $PSScriptRoot
$custDir = Join-Path $projRoot "ATC-Customer-Website"
$adminDir = Join-Path $projRoot "ATC-Admin-Website"
$beDir = Join-Path $projRoot "ATC-Backend"
$mlDir = Join-Path $beDir "ml-service"
$dbDir = Join-Path $beDir "database"
$logDir = Join-Path $dbDir "app-runtime\logs"
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$setupLog = Join-Path $logDir "first-setup.log"

function Write-Step([string]$msg) {
  $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $msg"
  Write-Host $line
  Add-Content -Path $setupLog -Value $line -Encoding UTF8
}

Write-Step "Starting ATC First-Time Setup in $projRoot"

# Verify required subdirectories
foreach ($req in @($custDir, $adminDir, $beDir)) {
  if (-not (Test-Path $req)) {
    throw "Missing required application directory: $req"
  }
}

# Deactivate unrelated virtualenv in current process if pointing outside project
if ($env:VIRTUAL_ENV -and -not ($env:VIRTUAL_ENV.StartsWith($mlDir, [System.StringComparison]::OrdinalIgnoreCase))) {
  Write-Step "Note: Active VIRTUAL_ENV ($env:VIRTUAL_ENV) is external; setup will use project-local $mlDir\.venv explicitly."
}

# Verify toolchain
$nodeVer = & node -v
$npmVer = & npm -v
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $pyCmd) { throw "Python 3.11+ not found on PATH." }
$pyVer = & python --version 2>&1
Write-Step "Toolchain: Node $nodeVer | npm $npmVer | $pyVer"

# Ensure .env files exist from .env.example (never overwrite existing .env)
foreach ($dir in @($custDir, $adminDir, $beDir)) {
  $envFile = Join-Path $dir ".env"
  $exampleFile = Join-Path $dir ".env.example"
  if (-not (Test-Path $envFile) -and (Test-Path $exampleFile)) {
    Copy-Item -Path $exampleFile -Destination $envFile -Force
    Write-Step "Created $envFile from .env.example"
  }
}

# Clean stale .tsbuildinfo files if any target dist is missing
$pkgBuilds = @(
  @{ Pkg = (Join-Path $beDir "packages\shared"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "packages\db"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "packages\agents"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "packages\event-system"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "packages\mcp-servers"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "packages\notification-engine"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "packages\verifiers"); Dist = "dist\index.js" },
  @{ Pkg = (Join-Path $beDir "server"); Dist = "dist\index.js" }
)
foreach ($entry in $pkgBuilds) {
  $tsb = Join-Path $entry.Pkg "tsconfig.tsbuildinfo"
  $distOut = Join-Path $entry.Pkg $entry.Dist
  if ((Test-Path $tsb) -and -not (Test-Path $distOut)) {
    Remove-Item $tsb -Force
    Write-Step "Removed stale .tsbuildinfo where dist was missing: $tsb"
  }
}

# Install Node dependencies & build each standalone project
if (-not $SkipNodeInstall) {
  foreach ($dir in @($beDir, $custDir, $adminDir)) {
    Write-Step "Installing npm dependencies in $dir..."
    Push-Location $dir
    try {
      npm install
      if ($LASTEXITCODE -ne 0) { throw "npm install failed in $dir" }
    } finally {
      Pop-Location
    }
  }
}

foreach ($dir in @($beDir, $custDir, $adminDir)) {
  Write-Step "Building $dir..."
  Push-Location $dir
  try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build failed in $dir" }
  } finally {
    Pop-Location
  }
}

# Configure Python ML virtualenv (.venv inside ATC-Backend\ml-service)
$venvPy = Join-Path $mlDir ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPy)) {
  Write-Step "Creating Python virtual environment at $mlDir\.venv..."
  & python -m venv (Join-Path $mlDir ".venv")
  if ($LASTEXITCODE -ne 0) { throw "Failed creating Python venv" }
}
if (-not $SkipPythonInstall) {
  Write-Step "Verifying Python ML dependencies inside $mlDir\.venv..."
  & $venvPy -m pip install --quiet -r (Join-Path $mlDir "requirements.txt")
  if ($LASTEXITCODE -ne 0) { throw "pip install -r requirements.txt failed" }
}

# Verify SQLite database directory & connectivity without modifying existing records
New-Item -ItemType Directory -Path $dbDir -Force | Out-Null
$dbPath = Join-Path $dbDir "atc.db"
if (Test-Path $dbPath) {
  & $venvPy -c "import sqlite3; c=sqlite3.connect(r'$dbPath'); print('DB OK: users=' + str(c.execute('SELECT count(*) FROM users').fetchone()[0]) + ', trips=' + str(c.execute('SELECT count(*) FROM trips').fetchone()[0]))"
} else {
  Write-Step "Database will initialize cleanly on first server start at $dbPath"
}

Write-Step "ATC First-Time Setup completed cleanly."
