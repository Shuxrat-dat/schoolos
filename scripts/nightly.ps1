# Ночное обслуживание SchoolOS (задача «SchoolOS - ночной перезапуск», 03:30):
# копия резервных копий на другой диск (если задан) и перезапуск сервера.
param([string]$BackupCopyTo = "")
$Root = Split-Path -Parent $PSScriptRoot
$Log = Join-Path $Root "data\server.log"
if ($BackupCopyTo) {
  & robocopy (Join-Path $Root "data\backups") $BackupCopyTo /E /R:1 /W:1 /NP /NFL /NDL | Out-Null
  Add-Content $Log "[$(Get-Date -Format s)] резервные копии скопированы в $BackupCopyTo"
}
Stop-ScheduledTask -TaskName "SchoolOS" -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*next*start*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 3
Start-ScheduledTask -TaskName "SchoolOS"
Add-Content $Log "[$(Get-Date -Format s)] ночной перезапуск"
