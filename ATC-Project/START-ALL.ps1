param(
  [ValidateSet("all", "customer", "admin", "backend", "ml")]
  [string]$Target = "all",
  [switch]$NoBrowser,
  [switch]$VerifyOnly
)

$ErrorActionPreference = "Stop"
$projRoot = $PSScriptRoot
$custDir = Join-Path $projRoot "ATC-Customer-Website"
$adminDir = Join-Path $projRoot "ATC-Admin-Website"
$beDir = Join-Path $projRoot "ATC-Backend"
$runtimeDir = Join-Path $beDir "database\app-runtime"
$logDir = Join-Path $runtimeDir "logs"
$pidFile = Join-Path $runtimeDir "atc-project-pids.json"

New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
New-Item -ItemType Directory -Path $logDir -Force | Out-Null

Add-Type -AssemblyName System.Net.Http
$httpClient = New-Object System.Net.Http.HttpClient
$httpClient.Timeout = [TimeSpan]::FromMilliseconds(1500)

function Test-HttpOk([string]$url) {
  try {
    $resp = $httpClient.GetAsync($url).GetAwaiter().GetResult()
    return $resp.IsSuccessStatusCode
  } catch {
    return $false
  }
}

function Wait-Http([string]$url, [int]$seconds = 30) {
  for ($i = 0; $i -lt ($seconds * 2); $i++) {
    if (Test-HttpOk $url) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Save-PidEntry([string]$name, [int]$processId, [int]$port) {
  $entries = @()
  if (Test-Path $pidFile) {
    try {
      $raw = Get-Content $pidFile -Raw | ConvertFrom-Json
      if ($raw) { $entries = @($raw) }
    } catch { }
  }
  $entries += @{ name = $name; pid = $processId; port = $port }
  Set-Content -Path $pidFile -Value ($entries | ConvertTo-Json -Depth 4) -Encoding UTF8
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) { throw "Node.js 22+ not found on PATH." }
$nodeExe = $nodeCmd.Source

$mlPy = Join-Path $beDir "ml-service\.venv\Scripts\python.exe"
if (-not (Test-Path $mlPy)) {
  throw "Python virtualenv missing at $mlPy. Run CHECK-SETUP.ps1 -Repair first."
}

$needMl = $Target -in @("all", "ml", "backend", "customer", "admin")
$needBackend = $Target -in @("all", "backend", "customer", "admin")
$needCustomer = $Target -in @("all", "customer")
$needAdmin = $Target -in @("all", "admin")

if ($needMl) {
  if (-not (Test-HttpOk "http://127.0.0.1:8000/health")) {
    Write-Host "[ML] Starting ATC ML Service (http://localhost:8000)..."
    $p = Start-Process -FilePath $mlPy `
      -ArgumentList "-m","uvicorn","main:app","--host","127.0.0.1","--port","8000" `
      -WorkingDirectory (Join-Path $beDir "ml-service") `
      -RedirectStandardOutput (Join-Path $logDir "ml.out.log") `
      -RedirectStandardError (Join-Path $logDir "ml.err.log") `
      -PassThru -WindowStyle Hidden
    Save-PidEntry "ml-service" $p.Id 8000
  } else {
    Write-Host "[ML] Reusing existing healthy ML Service on http://localhost:8000"
  }
  if (-not (Wait-Http "http://127.0.0.1:8000/health" 25)) {
    throw "ML Service failed health check on http://127.0.0.1:8000/health. See $logDir\ml.err.log"
  }
}

if ($needBackend) {
  if (-not (Test-HttpOk "http://127.0.0.1:3000/api/health")) {
    Write-Host "[Backend] Starting ATC Backend API (http://localhost:3000)..."
    $env:PORT = "3000"
    $env:HOST = "127.0.0.1"
    $env:DATABASE_URL = (Join-Path $beDir "database\atc.db")
    $env:ML_SERVICE_URL = "http://127.0.0.1:8000"
    $env:CORS_ORIGIN = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
    $tsxCli = Join-Path $beDir "node_modules\tsx\dist\cli.mjs"
    $srvDist = Join-Path $beDir "server\dist\index.js"
    $srvArgs = if (Test-Path $srvDist) { "`"$srvDist`"" } else { "`"$tsxCli`" src/index.ts" }
    $p = Start-Process -FilePath $nodeExe `
      -ArgumentList $srvArgs `
      -WorkingDirectory (Join-Path $beDir "server") `
      -RedirectStandardOutput (Join-Path $logDir "server.out.log") `
      -RedirectStandardError (Join-Path $logDir "server.err.log") `
      -PassThru -WindowStyle Hidden
    Save-PidEntry "backend-server" $p.Id 3000
  } else {
    Write-Host "[Backend] Reusing existing healthy Backend on http://localhost:3000"
  }
  if (-not (Wait-Http "http://127.0.0.1:3000/api/health" 30)) {
    throw "Backend failed health check on http://127.0.0.1:3000/api/health. See $logDir\server.err.log"
  }
}

if ($needCustomer) {
  if (-not (Test-HttpOk "http://localhost:5173/")) {
    Write-Host "[Customer] Starting ATC Customer Website (http://localhost:5173)..."
    $viteBin = Join-Path $custDir "node_modules\vite\bin\vite.js"
    $p = Start-Process -FilePath $nodeExe `
      -ArgumentList "`"$viteBin`" --port 5173 --strictPort --host" `
      -WorkingDirectory $custDir `
      -RedirectStandardOutput (Join-Path $logDir "customer.out.log") `
      -RedirectStandardError (Join-Path $logDir "customer.err.log") `
      -PassThru -WindowStyle Hidden
    Save-PidEntry "customer-website" $p.Id 5173
  } else {
    Write-Host "[Customer] Reusing existing Customer Website on http://localhost:5173"
  }
  if (-not (Wait-Http "http://localhost:5173/" 25)) {
    throw "Customer Website failed health check on http://localhost:5173. See $logDir\customer.err.log"
  }
}

if ($needAdmin) {
  if (-not (Test-HttpOk "http://localhost:5174/login")) {
    Write-Host "[Admin] Starting ATC Admin Website (http://localhost:5174)..."
    $viteBin = Join-Path $adminDir "node_modules\vite\bin\vite.js"
    $p = Start-Process -FilePath $nodeExe `
      -ArgumentList "`"$viteBin`" --port 5174 --strictPort --host" `
      -WorkingDirectory $adminDir `
      -RedirectStandardOutput (Join-Path $logDir "admin.out.log") `
      -RedirectStandardError (Join-Path $logDir "admin.err.log") `
      -PassThru -WindowStyle Hidden
    Save-PidEntry "admin-website" $p.Id 5174
  } else {
    Write-Host "[Admin] Reusing existing Admin Website on http://localhost:5174"
  }
  if (-not (Wait-Http "http://localhost:5174/login" 25)) {
    throw "Admin Website failed health check on http://localhost:5174. See $logDir\admin.err.log"
  }
}

Write-Host "ATC-Project services ready (target=$Target)."
if ($VerifyOnly) { exit 0 }

if (-not $NoBrowser) {
  $chromeExe = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($chromeExe) {
    if ($needCustomer) { Start-Process -FilePath $chromeExe -ArgumentList "http://localhost:5173" }
    if ($needAdmin) { Start-Process -FilePath $chromeExe -ArgumentList "http://localhost:5174" }
  } else {
    if ($needCustomer) { Start-Process "http://localhost:5173" }
    if ($needAdmin) { Start-Process "http://localhost:5174" }
  }
}
