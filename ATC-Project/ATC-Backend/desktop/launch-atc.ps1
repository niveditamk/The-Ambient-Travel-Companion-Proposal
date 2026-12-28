param(
  [switch]$Verify,
  [switch]$Predict,
  [ValidateSet("customer", "admin")]
  [string]$Mode = "admin"
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$beDir = Join-Path $root "ATC-Backend"
$serverDir = Join-Path $beDir "server"
if (-not (Test-Path $serverDir)) { $serverDir = Join-Path $root "apps\server" }
$serverEntry = Join-Path $serverDir "dist\index.js"
$portalFolder = if ($Mode -eq "customer") { "customer-portal" } else { "admin-portal" }
$sepPortalDir = if ($Mode -eq "customer") { "ATC-Customer-Website" } else { "ATC-Admin-Website" }
$dashboardDist = Join-Path $root "$sepPortalDir\dist"
if (-not (Test-Path $dashboardDist)) { $dashboardDist = Join-Path $root "apps\$portalFolder\dist" }
$preferredAppData = if ($env:ATC_APPDATA_DIR) { $env:ATC_APPDATA_DIR } else { Join-Path $env:LocalAppData "AmbientTravelCompanion" }
$appDataRoot = $preferredAppData
try {
  if (-not (Test-Path $appDataRoot)) {
    New-Item -ItemType Directory -Path $appDataRoot -Force -ErrorAction Stop | Out-Null
  }
  $probeFile = Join-Path $appDataRoot ".write-probe"
  [System.IO.File]::WriteAllText($probeFile, "ok")
  Remove-Item $probeFile -Force -ErrorAction SilentlyContinue
} catch {
  $appDataRoot = Join-Path $beDir "database\app-runtime"
}
$dataDir = Join-Path $appDataRoot "data"
$logDir = Join-Path $appDataRoot "logs"
$projDb = Join-Path $beDir "database\atc.db"
$dbFile = if ($env:DATABASE_URL) { $env:DATABASE_URL } elseif (Test-Path $projDb) { $projDb } else { Join-Path $dataDir "atc.db" }
$secretsFile = Join-Path $appDataRoot "runtime-secrets.env"
$mlDir = Join-Path $beDir "ml-service"
if (-not (Test-Path $mlDir)) { $mlDir = Join-Path $root "apps\ml-service" }
$mlPython = Join-Path $mlDir ".venv\Scripts\python.exe"

if (-not (Test-Path $serverEntry)) {
  throw "Server build missing ($serverEntry). Run 'npm run build' first."
}
if (-not (Test-Path (Join-Path $dashboardDist "index.html"))) {
  throw "Dashboard build missing ($dashboardDist\index.html). Run 'npm run build' first."
}
foreach ($d in @($appDataRoot, $dataDir, $logDir)) {
  if (-not (Test-Path $d)) {
    New-Item -ItemType Directory -Path $d -Force | Out-Null
  }
}

# Generate or load persistent CSPRNG production secrets in AppData
$secretKeys = @("JWT_SECRET", "ATC_DATA_ENCRYPTION_KEY", "AUDIT_SIGNING_SECRET", "WEBHOOK_SIGNING_SECRET")
$secrets = @{}
if (Test-Path $secretsFile) {
  foreach ($line in Get-Content $secretsFile -ErrorAction SilentlyContinue) {
    $idx = $line.IndexOf("=")
    if ($idx -gt 0) {
      $k = $line.Substring(0, $idx).Trim()
      $v = $line.Substring($idx + 1).Trim()
      if ($v) { $secrets[$k] = $v }
    }
  }
}
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$dirtySecrets = $false
foreach ($k in $secretKeys) {
  $fromEnv = [Environment]::GetEnvironmentVariable($k)
  if ($fromEnv -and $fromEnv.Length -ge 24) {
    $secrets[$k] = $fromEnv
  } elseif (-not $secrets.ContainsKey($k) -or $secrets[$k].Length -lt 24) {
    $bytes = New-Object byte[] 32
    $rng.GetBytes($bytes)
    $secrets[$k] = [Convert]::ToBase64String($bytes)
    $dirtySecrets = $true
  }
}
$rng.Dispose()
if ($dirtySecrets) {
  ($secrets.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) | Set-Content -Path $secretsFile -Encoding UTF8
}

function Test-PortFree([int]$port) {
  foreach ($hostAddr in @("127.0.0.1", "::1")) {
    $client = $null
    try {
      $client = New-Object System.Net.Sockets.TcpClient
      $iar = $client.BeginConnect($hostAddr, $port, $null, $null)
      if ($iar.AsyncWaitHandle.WaitOne(120) -and $client.Connected) {
        return $false
      }
    } catch { } finally {
      if ($client) { try { $client.Close() } catch { } }
    }
  }
  $l4 = $null
  try {
    $l4 = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
    $l4.ExclusiveAddressUse = $true
    $l4.Start()
    $l4.Stop()
    return $true
  } catch {
    if ($l4) { try { $l4.Stop() } catch { } }
    return $false
  }
}

function Get-FreePort([int[]]$candidates) {
  foreach ($p in $candidates) {
    if (Test-PortFree $p) { return $p }
  }
  return $candidates[-1]
}

$mlPort = Get-FreePort (8000..8020)
$mlProc = $null
if (Test-Path $mlPython) {
  $env:ML_SERVICE_PORT = "$mlPort"
  $mlOutLog = Join-Path $logDir "launcher-ml.out.log"
  $mlErrLog = Join-Path $logDir "launcher-ml.err.log"
  $mlProc = Start-Process -FilePath $mlPython `
    -ArgumentList "-m","uvicorn","main:app","--host","127.0.0.1","--port","$mlPort" `
    -WorkingDirectory $mlDir `
    -RedirectStandardOutput $mlOutLog `
    -RedirectStandardError $mlErrLog `
    -PassThru -WindowStyle Hidden
}

$srvProc = $null
$apiPort = $null
$wc = New-Object System.Net.WebClient
$candidateApiPorts = @(3001, 3002, 3005, 3010) + (3100..3120)
$lastErrDetail = ""

try {
  foreach ($candidate in $candidateApiPorts) {
    if (-not (Test-PortFree $candidate)) { continue }

    $env:PORT = "$candidate"
    $env:HOST = "127.0.0.1"
    $env:NODE_ENV = "production"
    $env:PORTAL_DIST_DIR = $dashboardDist
    $env:DASHBOARD_DIST_DIR = $dashboardDist
    $env:ATC_PORTAL_MODE = $Mode
    $env:DATABASE_URL = $dbFile
    $env:ML_SERVICE_URL = "http://127.0.0.1:$mlPort"
    foreach ($kv in $secrets.GetEnumerator()) {
      [Environment]::SetEnvironmentVariable($kv.Key, $kv.Value, "Process")
    }

    $srvOutLog = Join-Path $logDir "launcher-server.out.log"
    $srvErrLog = Join-Path $logDir "launcher-server.err.log"

    $srvProc = Start-Process -FilePath "node" `
      -ArgumentList "`"$serverEntry`"" `
      -WorkingDirectory $root `
      -RedirectStandardOutput $srvOutLog `
      -RedirectStandardError $srvErrLog `
      -PassThru -WindowStyle Hidden

    $healthy = $false
    for ($i = 0; $i -lt 30; $i++) {
      if ($srvProc.HasExited) { break }
      try {
        $h = $wc.DownloadString("http://127.0.0.1:$candidate/api/health")
        if ($h -match '"service":"atc-server"' -and $h -match '"healthy"') {
          $healthy = $true
          break
        }
      } catch {
        Start-Sleep -Milliseconds 300
      }
    }

    if ($healthy) {
      $apiPort = $candidate
      break
    }

    if ($srvProc -and -not $srvProc.HasExited) {
      Stop-Process -Id $srvProc.Id -Force -ErrorAction SilentlyContinue
    }
    $srvProc = $null
    if (Test-Path $srvErrLog) {
      $lastErrDetail = (Get-Content $srvErrLog -Raw -ErrorAction SilentlyContinue)
    }
  }

  if (-not $apiPort) {
    throw "ATC Server failed to start on candidate ports. Last error log: $lastErrDetail"
  }

  $entryPath = if ($Mode -eq "customer") { "/" } else { "/login" }
  $uiReady = $false
  for ($u = 0; $u -lt 15; $u++) {
    try {
      $htmlCheck = $wc.DownloadString("http://127.0.0.1:$apiPort$entryPath")
      $setupCheck = $wc.DownloadString("http://127.0.0.1:$apiPort/api/auth/setup-status")
      if ($htmlCheck -match 'id="root"' -and $setupCheck -match '"needsInitialAdmin"') {
        $uiReady = $true
        break
      }
    } catch { }
    Start-Sleep -Milliseconds 300
  }
  if (-not $uiReady) {
    throw "ATC Server answered /api/health on port $apiPort, but $entryPath HTML or /api/auth/setup-status failed."
  }

  if ($Verify) {
    $html = $wc.DownloadString("http://127.0.0.1:$apiPort$entryPath")
    $setup = $wc.DownloadString("http://127.0.0.1:$apiPort/api/auth/setup-status")
    Write-Output "LAUNCHER VERIFY OK ($Mode): apiPort=$apiPort htmlLen=$($html.Length) hasRoot=$($html.Contains('id="root"')) setup=$setup db=$dbFile"
    if ($mlProc -and -not $mlProc.HasExited) {
      for ($j = 0; $j -lt 20; $j++) {
        try {
          $mlh = $wc.DownloadString("http://127.0.0.1:$mlPort/health")
          Write-Output "ML SERVICE VERIFY OK: port=$mlPort body=$mlh"
          break
        } catch { Start-Sleep -Milliseconds 300 }
      }
    }
  }
  if ($Predict) {
    if ($mlProc -and -not $mlProc.HasExited) {
      for ($j = 0; $j -lt 20; $j++) {
        try {
          $null = $wc.DownloadString("http://127.0.0.1:$mlPort/health")
          break
        } catch { Start-Sleep -Milliseconds 300 }
      }
    }
    $arr = Invoke-RestMethod -Uri "http://127.0.0.1:$apiPort/api/ml/predict-arrival" -Method POST -ContentType "application/json" -Body '{"estimated_arrival_minutes_from_now":120,"deadline_minutes_from_now":140,"delay_minutes":90,"is_domestic":true}'
    $risk = Invoke-RestMethod -Uri "http://127.0.0.1:$apiPort/api/ml/predict-risk" -Method POST -ContentType "application/json" -Body '{"delay_minutes":90,"weather_severity":0.7,"congestion_score":0.6,"hour_of_day":19}'
    $conn = Invoke-RestMethod -Uri "http://127.0.0.1:$apiPort/api/ml/predict-connection" -Method POST -ContentType "application/json" -Body '{"buffer_minutes":20,"delay_minutes":45}'
    Write-Output "ARRIVAL PREDICTION: $($arr.data | ConvertTo-Json -Compress)"
    Write-Output "RISK PREDICTION: $($risk.data | ConvertTo-Json -Compress)"
    Write-Output "CONNECTION PREDICTION: $($conn.data | ConvertTo-Json -Compress)"
  }
  if (-not $Verify -and -not $Predict) {
    Write-Host "Ambient Travel Companion running at http://127.0.0.1:$apiPort/login (ML service on port $mlPort)" -ForegroundColor Cyan
    Start-Process "http://127.0.0.1:$apiPort/login"
    Write-Host "Press Enter to stop all ATC services..." -ForegroundColor Yellow
    [void][Console]::ReadLine()
  }
} finally {
  if ($srvProc -and -not $srvProc.HasExited) { Stop-Process -Id $srvProc.Id -Force -ErrorAction SilentlyContinue }
  if ($mlProc -and -not $mlProc.HasExited) { Stop-Process -Id $mlProc.Id -Force -ErrorAction SilentlyContinue }
}
