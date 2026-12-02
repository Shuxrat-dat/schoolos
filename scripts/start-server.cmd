@echo off
rem Запуск сервера SchoolOS. Вызывается задачей планировщика «SchoolOS» при включении компьютера.
rem Если процесс завершится (сбой, обновление), он перезапускается через 5 секунд.
chcp 65001 >nul
cd /d "%~dp0.."
if not exist data mkdir data
set NODE_ENV=production
if "%SCHOOLOS_PORT%"=="" set SCHOOLOS_PORT=3000
rem Полный путь к node.exe передаёт задача (у учётной записи SYSTEM может не быть node в PATH).
if "%SCHOOLOS_NODE%"=="" set "SCHOOLOS_NODE=node"
:loop
echo [%date% %time%] запуск SchoolOS на порту %SCHOOLOS_PORT% >> data\server.log
"%SCHOOLOS_NODE%" node_modules\next\dist\bin\next start -p %SCHOOLOS_PORT% -H 0.0.0.0 >> data\server.log 2>&1
echo [%date% %time%] сервер остановлен, перезапуск через 5 секунд >> data\server.log
rem timeout не работает без консоли (задача от SYSTEM), поэтому пауза через ping.
ping -n 6 127.0.0.1 >nul
goto loop
