param(
  [switch]$NoBrowser,
  [switch]$VerifyOnly
)

$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$runtimeDir = Join-Path $root "data\app-runtime"
$logDir = Join-Path $runtimeDir "logs"
$pidFile = Join-Path $runtimeDir "atc-pids.json"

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
if (-not $nodeCmd) { throw "Node.js 22+ is required on PATH." }
$nodeExe = $nodeCmd.Source

$mlPy = Join-Path $root "apps\ml-service\.venv\Scripts\python.exe"
if (-not (Test-Path $mlPy)) {
  $mlPy = Join-Path $root "apps\ml-service\.venv311\Scripts\python.exe"
}
if (-not (Test-Path $mlPy)) {
  throw "Python 3.11 virtualenv not found under apps\ml-service\.venv or .venv311."
}

$tsxCli = Join-Path $root "node_modules\tsx\dist\cli.mjs"
$serverEntryJs = Join-Path $root "apps\server\dist\index.js"
$viteBin = Join-Path $root "node_modules\vite\bin\vite.js"

# 1. Start ML Service on 127.0.0.1:8000 if not already live
if (-not (Test-HttpOk "http://127.0.0.1:8000/health")) {
  Write-Host "[1/4] Starting ATC - ML Service (http://localhost:8000)..."
  $mlDir = Join-Path $root "apps\ml-service"
  $p = Start-Process -FilePath $mlPy `
    -ArgumentList "-m","uvicorn","main:app","--host","127.0.0.1","--port","8000" `
    -WorkingDirectory $mlDir `
    -RedirectStandardOutput (Join-Path $logDir "start-ml.out.log") `
    -RedirectStandardError (Join-Path $logDir "start-ml.err.log") `
    -PassThru -WindowStyle Hidden
  Save-PidEntry "ml-service" $p.Id 8000
} else {
  Write-Host "[1/4] ATC - ML Service already running on http://localhost:8000"
}

if (-not (Wait-Http "http://127.0.0.1:8000/health" 25)) {
  throw "ML Service failed to respond on http://127.0.0.1:8000/health. Check $logDir\start-ml.err.log"
}

# 2. Start Backend on 127.0.0.1:3000 if not already live
if (-not (Test-HttpOk "http://127.0.0.1:3000/api/health")) {
  Write-Host "[2/4] Starting ATC - Backend (http://localhost:3000)..."
  $env:PORT = "3000"
  $env:HOST = "127.0.0.1"
  $env:ML_SERVICE_URL = "http://127.0.0.1:8000"
  $env:CORS_ORIGIN = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
  $serverDir = Join-Path $root "apps\server"
  $srvArgs = if (Test-Path $tsxCli) { "`"$tsxCli`" src/index.ts" } else { "`"$serverEntryJs`"" }
  $p = Start-Process -FilePath $nodeExe `
    -ArgumentList $srvArgs `
    -WorkingDirectory $serverDir `
    -RedirectStandardOutput (Join-Path $logDir "start-server.out.log") `
    -RedirectStandardError (Join-Path $logDir "start-server.err.log") `
    -PassThru -WindowStyle Hidden
  Save-PidEntry "backend-server" $p.Id 3000
} else {
  Write-Host "[2/4] ATC - Backend already running on http://localhost:3000"
}

if (-not (Wait-Http "http://127.0.0.1:3000/api/health" 30)) {
  throw "Backend server failed to respond on http://127.0.0.1:3000/api/health. Check $logDir\start-server.err.log"
}

# 3. Start Customer Website on http://localhost:5173
if (-not (Test-HttpOk "http://localhost:5173/")) {
  Write-Host "[3/4] Starting ATC - Customer Website (http://localhost:5173)..."
  $custDir = Join-Path $root "apps\customer-portal"
  $p = Start-Process -FilePath $nodeExe `
    -ArgumentList "`"$viteBin`" --port 5173 --strictPort --host" `
    -WorkingDirectory $custDir `
    -RedirectStandardOutput (Join-Path $logDir "start-customer.out.log") `
    -RedirectStandardError (Join-Path $logDir "start-customer.err.log") `
    -PassThru -WindowStyle Hidden
  Save-PidEntry "customer-portal" $p.Id 5173
} else {
  Write-Host "[3/4] ATC - Customer Website already running on http://localhost:5173"
}

if (-not (Wait-Http "http://localhost:5173/" 25)) {
  throw "Customer Website failed to respond on http://localhost:5173. Check $logDir\start-customer.err.log"
}

# 4. Start Admin Website on http://localhost:5174
if (-not (Test-HttpOk "http://localhost:5174/login")) {
  Write-Host "[4/4] Starting ATC - Admin Website (http://localhost:5174)..."
  $adminDir = Join-Path $root "apps\admin-portal"
  $p = Start-Process -FilePath $nodeExe `
    -ArgumentList "`"$viteBin`" --port 5174 --strictPort --host" `
    -WorkingDirectory $adminDir `
    -RedirectStandardOutput (Join-Path $logDir "start-admin.out.log") `
    -RedirectStandardError (Join-Path $logDir "start-admin.err.log") `
    -PassThru -WindowStyle Hidden
  Save-PidEntry "admin-portal" $p.Id 5174
} else {
  Write-Host "[4/4] ATC - Admin Website already running on http://localhost:5174"
}

if (-not (Wait-Http "http://localhost:5174/login" 25)) {
  throw "Admin Website failed to respond on http://localhost:5174. Check $logDir\start-admin.err.log"
}

Write-Host "ALL FOUR ATC SERVICES HEALTHY:"
Write-Host " - ML Service:       http://localhost:8000/docs"
Write-Host " - Backend API:      http://localhost:3000/api/health"
Write-Host " - Customer Website: http://localhost:5173"
Write-Host " - Admin Website:    http://localhost:5174"

if ($VerifyOnly) {
  exit 0
}

if (-not $NoBrowser) {
  Start-Process "http://localhost:5173"
  Start-Process "http://localhost:5174"
}
