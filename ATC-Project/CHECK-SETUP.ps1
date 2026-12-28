param(
  [switch]$Repair
)

$ErrorActionPreference = "Continue"
$projRoot = $PSScriptRoot
$custDir = Join-Path $projRoot "ATC-Customer-Website"
$adminDir = Join-Path $projRoot "ATC-Admin-Website"
$beDir = Join-Path $projRoot "ATC-Backend"

Write-Host "=== ATC-Project Environment & Dependency Check ==="
$nodeVer = (& node -v 2>$null)
$npmVer = (& npm -v 2>$null)
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
$pyVer = if ($pyCmd) { & python --version 2>&1 } else { "MISSING" }
$gitVer = (& git --version 2>$null)

$codeCmd = Get-Command code -ErrorAction SilentlyContinue
$codeExe = if ($codeCmd) { $codeCmd.Source } else {
  @(
    "$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe",
    "$env:ProgramFiles\Microsoft VS Code\Code.exe",
    "${env:ProgramFiles(x86)}\Microsoft VS Code\Code.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
}

Write-Host "Node.js: $nodeVer"
Write-Host "npm:     $npmVer"
Write-Host "Python:  $pyVer"
Write-Host "Git:     $gitVer"
Write-Host "VS Code: $codeExe"

$apps = @(
  @{ Name = "ATC-Customer-Website"; Dir = $custDir; Env = (Join-Path $custDir ".env"); Example = (Join-Path $custDir ".env.example"); Asset = (Join-Path $custDir "public\images\customer-sunrise-flight.jpg") },
  @{ Name = "ATC-Admin-Website"; Dir = $adminDir; Env = (Join-Path $adminDir ".env"); Example = (Join-Path $adminDir ".env.example"); Asset = (Join-Path $adminDir "public\images\login-aircraft-sky.jpg") },
  @{ Name = "ATC-Backend"; Dir = $beDir; Env = (Join-Path $beDir ".env"); Example = (Join-Path $beDir ".env.example"); Asset = (Join-Path $beDir "database\atc.db") }
)

foreach ($app in $apps) {
  $hasNm = Test-Path (Join-Path $app.Dir "node_modules")
  $hasEnv = Test-Path $app.Env
  $hasAsset = Test-Path $app.Asset
  Write-Host ("[{0}] node_modules={1} env={2} asset={3}" -f $app.Name, $hasNm, $hasEnv, $hasAsset)
  if ($Repair -and -not $hasEnv -and (Test-Path $app.Example)) {
    Copy-Item $app.Example $app.Env -Force
    Write-Host " -> Created $($app.Env) from .env.example"
  }
  if ($Repair -and -not $hasNm) {
    Write-Host " -> Installing dependencies in $($app.Name)..."
    Push-Location $app.Dir
    npm install
    Pop-Location
  }
}

$venvPy = Join-Path $beDir "ml-service\.venv\Scripts\python.exe"
Write-Host ("[Python ML venv] present={0}" -f (Test-Path $venvPy))
if ($Repair -and -not (Test-Path $venvPy) -and $pyCmd) {
  Write-Host " -> Creating Python 3.11 venv in ATC-Backend\ml-service\.venv..."
  & python -m venv (Join-Path $beDir "ml-service\.venv")
  & $venvPy -m pip install --upgrade pip
  & $venvPy -m pip install -r (Join-Path $beDir "ml-service\requirements.txt")
}

if (Test-Path $venvPy) {
  & $venvPy -c "import sqlite3; c=sqlite3.connect(r'$($beDir)\database\atc.db'); print('[SQLite DB] users=' + str(c.execute('SELECT count(*) FROM users').fetchone()[0]) + ', trips=' + str(c.execute('SELECT count(*) FROM trips').fetchone()[0]))"
}

foreach ($p in @(8000, 3000, 5173, 5174)) {
  $c = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  $state = if ($c) { "LISTENING (PID $($c[0].OwningProcess))" } else { "AVAILABLE" }
  Write-Host "Port ${p}: $state"
}
