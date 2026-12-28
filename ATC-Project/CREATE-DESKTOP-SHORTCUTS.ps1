$ErrorActionPreference = "Stop"
$desk = [Environment]::GetFolderPath('Desktop')
$proj = $PSScriptRoot
$ws = New-Object -ComObject WScript.Shell

$defs = @(
  @{ Name = 'ATC Customer Website'; Target = (Join-Path $proj 'START-CUSTOMER.bat'); Work = $proj; Icon = 'shell32.dll,14' },
  @{ Name = 'ATC Admin Website'; Target = (Join-Path $proj 'START-ADMIN.bat'); Work = $proj; Icon = 'shell32.dll,21' },
  @{ Name = 'ATC Start All'; Target = (Join-Path $proj 'START-ALL.bat'); Work = $proj; Icon = 'shell32.dll,137' },
  @{ Name = 'ATC Stop All'; Target = (Join-Path $proj 'STOP-ALL.bat'); Work = $proj; Icon = 'shell32.dll,27' },
  @{ Name = 'ATC Customer VS Code'; Target = (Join-Path $proj 'OPEN-CUSTOMER-VSCODE.bat'); Work = $proj; Icon = 'shell32.dll,1' },
  @{ Name = 'ATC Admin VS Code'; Target = (Join-Path $proj 'OPEN-ADMIN-VSCODE.bat'); Work = $proj; Icon = 'shell32.dll,1' },
  @{ Name = 'ATC Backend VS Code'; Target = (Join-Path $proj 'OPEN-BACKEND-VSCODE.bat'); Work = $proj; Icon = 'shell32.dll,1' }
)

foreach ($d in $defs) {
  $lnkPath = Join-Path $desk ($d.Name + '.lnk')
  $s = $ws.CreateShortcut($lnkPath)
  $s.TargetPath = $d.Target
  $s.WorkingDirectory = $d.Work
  $s.IconLocation = $d.Icon
  $s.Save()
  Write-Output "CREATED: $lnkPath"
}
