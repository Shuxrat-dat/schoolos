<#
  Установка SchoolOS на компьютер-сервер школы (Windows 10/11).

  Запуск: PowerShell от имени администратора, в папке проекта:
    powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1

  Что делает:
    1. Проверяет Node.js (нужна версия 20 или новее).
    2. Устанавливает зависимости и собирает приложение.
    3. Создаёт папку data (база, журнал событий терминалов, резервные копии).
    4. Регистрирует задачу «SchoolOS» — сервер запускается при включении компьютера, даже без входа в Windows.
    5. Регистрирует задачу «SchoolOS — ночной перезапуск» (каждый день в 03:30).
    6. Открывает порт в брандмауэре Windows для сети школы (частная/доменная сеть).
    7. Отключает спящий режим при питании от сети (сервер должен работать круглосуточно).
    8. По желанию — ежедневная копия резервных копий на другой диск (-BackupCopyTo D:\SchoolOS-backup).

  Повторный запуск безопасен: используется для обновления приложения (данные в папке data не затрагиваются).
#>
param(
  [int]$Port = 3000,
  [string]$BackupCopyTo = "",
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Step($t) { Write-Host ""; Write-Host "==> $t" -ForegroundColor Cyan }

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host "Запустите PowerShell от имени администратора." -ForegroundColor Red; exit 1 }

Step "Проверка Node.js"
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Write-Host "Node.js не найден. Установите LTS-версию с https://nodejs.org и запустите скрипт снова." -ForegroundColor Red; exit 1 }
$ver = (& node -v).TrimStart("v")
if ([int]($ver.Split(".")[0]) -lt 20) { Write-Host "Нужен Node.js 20 или новее, установлен $ver" -ForegroundColor Red; exit 1 }
Write-Host "Node.js $ver"

if (-not $SkipBuild) {
  # Если сервер уже работает (обновление) — останавливаем, чтобы освободить файлы сборки.
  if (Get-ScheduledTask -TaskName "SchoolOS" -ErrorAction SilentlyContinue) {
    Step "Остановка работающего сервера"
    Stop-ScheduledTask -TaskName "SchoolOS" -ErrorAction SilentlyContinue
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like "*next*start*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
  }
  Step "Установка зависимостей (npm ci)"
  & npm ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Write-Host "Ошибка npm ci" -ForegroundColor Red; exit 1 }
  Step "Сборка приложения"
  & npm run build
  if ($LASTEXITCODE -ne 0) { Write-Host "Ошибка сборки" -ForegroundColor Red; exit 1 }
}

Step "Папка данных"
$Data = Join-Path $Root "data"
New-Item -ItemType Directory -Force -Path $Data, (Join-Path $Data "backups") | Out-Null
Write-Host $Data

Step "Автозапуск сервера (задача SchoolOS)"
$cmd = Join-Path $Root "scripts\start-server.cmd"
$nodeExe = (Get-Command node).Source
Write-Host "Node.js: $nodeExe"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"set SCHOOLOS_PORT=$Port&& set `"SCHOOLOS_NODE=$nodeExe`"&& `"$cmd`"`"" -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -AtStartup
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName "SchoolOS" -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description "Сервер SchoolOS (порт $Port)" -Force | Out-Null

Step "Ночной перезапуск (03:30)"
$nightly = Join-Path $Root "scripts\nightly.ps1"
$arg = "-NoProfile -ExecutionPolicy Bypass -File `"$nightly`""
if ($BackupCopyTo) {
  New-Item -ItemType Directory -Force -Path $BackupCopyTo | Out-Null
  $arg += " -BackupCopyTo `"$BackupCopyTo`""
  Write-Host "Копии резервных копий: $BackupCopyTo"
}
$a2 = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $arg -WorkingDirectory $Root
$t2 = New-ScheduledTaskTrigger -Daily -At "03:30"
Register-ScheduledTask -TaskName "SchoolOS - ночной перезапуск" -Action $a2 -Trigger $t2 -Principal $principal -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Force | Out-Null

Step "Брандмауэр: порт $Port для сети школы"
Get-NetFirewallRule -DisplayName "SchoolOS*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "SchoolOS (TCP $Port)" -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private,Domain | Out-Null
$public = Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq "Public" }
if ($public) { Write-Host "Внимание: сеть «$($public.Name)» помечена как общественная. Сделайте её частной (Параметры → Сеть → Свойства), иначе другие устройства не подключатся." -ForegroundColor Yellow }

Step "Электропитание: без спящего режима от сети"
& powercfg /change standby-timeout-ac 0 | Out-Null
& powercfg /change hibernate-timeout-ac 0 | Out-Null

Step "Запуск сервера"
Start-ScheduledTask -TaskName "SchoolOS"
$ok = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 2
  try { Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/api/auth/status" -TimeoutSec 3 | Out-Null; $ok = $true; break } catch { }
}
# Только адаптеры со шлюзом — виртуальные (Hyper-V, VMware, VPN) адреса в школе только путают.
$ips = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq "Up" } | ForEach-Object { $_.IPv4Address.IPAddress } | Where-Object { $_ -match '^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)' }
Write-Host ""
if ($ok) { Write-Host "SchoolOS работает." -ForegroundColor Green } else { Write-Host "Сервер не ответил за минуту. Журнал: $Data\server.log" -ForegroundColor Yellow }
foreach ($ip in $ips) {
  Write-Host "  Адрес для компьютеров и телефонов школы:  http://${ip}:$Port"
  Write-Host "  Адрес для терминалов Hikvision (HTTP Listening):  http://${ip}:$Port/api/hik/event"
}
Write-Host "  Совет: закрепите IP этого компьютера в роутере (резервирование DHCP), иначе адрес может смениться."
Write-Host "  Первый вход: откройте адрес в браузере и создайте главного администратора."
