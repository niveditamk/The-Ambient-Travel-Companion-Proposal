param([switch]$Verify, [switch]$Predict)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$serverDir = Join-Path $root "apps\server"
$serverEntry = Join-Path $serverDir "dist\index.js"
$dashboardDist = Join-Path $root "apps\dashboard\dist"
$dbFile = Join-Path $serverDir "data\atc.db"
$logDir = Join-Path $serverDir "data"
$mlDir = Join-Path $root "apps\ml-service"
$mlPython = Join-Path $mlDir ".venv\Scripts\python.exe"

if (-not (Test-Path $serverEntry)) {
  throw "Server build missing ($serverEntry). Run 'npm run build' first."
}
if (-not (Test-Path $logDir)) {
  New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

function Test-PortFree([int]$port) {
  # 1. Check if anything already accepts TCP connections on 127.0.0.1 or ::1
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

  # 2. Verify exclusive bind succeeds on IPv4 loopback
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
    $env:DASHBOARD_DIST_DIR = $dashboardDist
    $env:DATABASE_URL = $dbFile
    $env:ML_SERVICE_URL = "http://127.0.0.1:$mlPort"

    $srvOutLog = Join-Path $logDir "launcher-server.out.log"
    $srvErrLog = Join-Path $logDir "launcher-server.err.log"

    $srvProc = Start-Process -FilePath "node" `
      -ArgumentList "`"$serverEntry`"" `
      -WorkingDirectory $serverDir `
      -RedirectStandardOutput $srvOutLog `
      -RedirectStandardError $srvErrLog `
      -PassThru -WindowStyle Hidden

    $healthy = $false
    for ($i = 0; $i -lt 25; $i++) {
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

  # Verify React frontend HTML root is actually served before opening browser
  $uiReady = $false
  for ($u = 0; $u -lt 15; $u++) {
    try {
      $htmlCheck = $wc.DownloadString("http://127.0.0.1:$apiPort/")
      if ($htmlCheck -match 'id="root"') {
        $uiReady = $true
        break
      }
    } catch { }
    Start-Sleep -Milliseconds 300
  }
  if (-not $uiReady) {
    throw "ATC Server answered /api/health on port $apiPort, but dashboard HTML (id=root) did not load."
  }

  if ($Verify) {
    $html = $wc.DownloadString("http://127.0.0.1:$apiPort/")
    Write-Output "LAUNCHER VERIFY OK: apiPort=$apiPort htmlLen=$($html.Length) hasRoot=$($html.Contains('id="root"'))"
    if ($mlProc -and -not $mlProc.HasExited) {
      for ($j = 0; $j -lt 15; $j++) {
        try {
          $mlh = $wc.DownloadString("http://127.0.0.1:$mlPort/health")
          Write-Output "ML SERVICE VERIFY OK: port=$mlPort body=$mlh"
          break
        } catch { Start-Sleep -Milliseconds 300 }
      }
    }
  } elseif ($Predict) {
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
  } else {
    $launchUrl = "http://127.0.0.1:$apiPort"
    try {
      $loginRes = Invoke-RestMethod -Uri "http://127.0.0.1:$apiPort/api/auth/login" -Method POST -ContentType "application/json" -Body '{"email":"admin@acme.com","password":"atc-admin-2026"}'
      if ($loginRes.success -and $loginRes.data.token) {
        $launchUrl = "http://127.0.0.1:$apiPort/#atc_token=$([uri]::EscapeDataString($loginRes.data.token))"
      }
    } catch { }
    Write-Host "Ambient Travel Companion running at http://127.0.0.1:$apiPort (ML service on port $mlPort)" -ForegroundColor Cyan
    Start-Process $launchUrl
    Write-Host "Press Enter to stop all ATC services..." -ForegroundColor Yellow
    [void][Console]::ReadLine()
  }
} finally {
  if ($srvProc -and -not $srvProc.HasExited) { Stop-Process -Id $srvProc.Id -Force -ErrorAction SilentlyContinue }
  if ($mlProc -and -not $mlProc.HasExited) { Stop-Process -Id $mlProc.Id -Force -ErrorAction SilentlyContinue }
}
