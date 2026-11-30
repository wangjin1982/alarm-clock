@echo off
chcp 936 >nul
title Jinger 陪课工作台 - 启动器
cd /d "%~dp0"

rem 已在运行则直接打开浏览器（防端口叠绑/僵尸进程）
curl -s -o nul -m 2 http://127.0.0.1:3001
if %errorlevel%==0 goto open

echo [Jinger] 正在启动本地服务（最小化窗口；关闭那个窗口即停止服务）...
start "JingerWorkbenchServer" /min cmd /c "npm run dev"

rem 等待服务就绪（最多约 60 秒）
set /a tries=0
:wait
ping -n 2 127.0.0.1 >nul
curl -s -o nul -m 2 http://127.0.0.1:3001
if %errorlevel%==0 goto open
set /a tries+=1
if %tries% lss 30 goto wait

echo [Jinger] 服务启动失败：请确认已安装 Node.js 并在本目录执行过 npm install。
rem 无键盘环境下用等待代替 pause，避免挂死；真实双击时同样只等 20 秒
ping -n 21 127.0.0.1 >nul
exit /b 1

:open
start "" http://127.0.0.1:3001
echo [Jinger] 已在浏览器打开工作台（http://127.0.0.1:3001）。
echo [Jinger] 提示：使用期间请不要关闭最小化的服务窗口。
ping -n 3 127.0.0.1 >nul
exit /b 0
