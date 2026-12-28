$ErrorActionPreference = "Continue"
$projRoot = Split-Path -Parent $PSScriptRoot
$custDir = Join-Path $projRoot "ATC-Customer-Website"
$adminDir = Join-Path $projRoot "ATC-Admin-Website"
$beDir = Join-Path $projRoot "ATC-Backend"

Write-Host "=== ATC-Project Source-Only Environment Check ==="
Write-Host "Node.js: $(& node -v 2>$null)"
Write-Host "npm:     $(& npm -v 2>$null)"
$pyCmd = Get-Command python -ErrorAction SilentlyContinue
Write-Host ("Python:  {0}" -f $(if ($pyCmd) { & python --version 2>&1 } else { "MISSING" }))

$apps = @(
  @{ Name = "ATC-Customer-Website"; Dir = $custDir; Env = (Join-Path $custDir ".env"); Asset = (Join-Path $custDir "public\images\customer-sunrise-flight.svg") },
  @{ Name = "ATC-Admin-Website"; Dir = $adminDir; Env = (Join-Path $adminDir ".env"); Asset = (Join-Path $adminDir "public\images\login-aircraft-sky.svg") },
  @{ Name = "ATC-Backend"; Dir = $beDir; Env = (Join-Path $beDir ".env"); Asset = (Join-Path $beDir "migrations\0000_minor_diamondback.sql") }
)

foreach ($app in $apps) {
  $hasNm = Test-Path (Join-Path $app.Dir "node_modules")
  $hasEnv = Test-Path $app.Env
  $hasAsset = Test-Path $app.Asset
  Write-Host ("[{0}] node_modules={1} env={2} asset={3}" -f $app.Name, $hasNm, $hasEnv, $hasAsset)
}

$venvPy = Join-Path $beDir "ml-service\.venv\Scripts\python.exe"
Write-Host ("[Python ML venv] present={0}" -f (Test-Path $venvPy))
Write-Host ("[SQLite App DB]  present={0}" -f (Test-Path (Join-Path $beDir "database\atc.db")))
Write-Host ("[SQLite Test DB] present={0}" -f (Test-Path (Join-Path $beDir "database\atc-test.db")))

foreach ($p in @(8000, 3000, 5173, 5174)) {
  $c = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
  $state = if ($c) { "LISTENING (PID $($c[0].OwningProcess))" } else { "AVAILABLE" }
  Write-Host "Port ${p}: $state"
}
