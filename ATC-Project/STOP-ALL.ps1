$ErrorActionPreference = "SilentlyContinue"
$projRoot = $PSScriptRoot
$pidFile = Join-Path $projRoot "ATC-Backend\database\app-runtime\atc-project-pids.json"

if (Test-Path $pidFile) {
  $entries = @()
  try {
    $raw = Get-Content $pidFile -Raw | ConvertFrom-Json
    if ($raw) { $entries = @($raw) }
  } catch { }

  foreach ($entry in $entries) {
    $targetPid = [int]$entry.pid
    if ($targetPid -le 0) { continue }
    $proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue
    if ($proc) {
      Write-Host "Stopping $($entry.name) (PID $targetPid, port $($entry.port))..."
      & taskkill.exe /PID $targetPid /T /F | Out-Null
    }
  }
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
}

foreach ($port in @(8000, 3000, 5173, 5174)) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($conn in $conns) {
    $owningPid = [int]$conn.OwningProcess
    if ($owningPid -gt 0) {
      Write-Host "Freeing port $port (PID $owningPid)..."
      & taskkill.exe /PID $owningPid /T /F | Out-Null
    }
  }
}

Write-Host "Stopped all ATC-Project processes cleanly."
