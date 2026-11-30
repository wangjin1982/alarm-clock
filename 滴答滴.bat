@echo off
chcp 936 >nul
title 滴答滴
rem 已安装的程序版优先；没装过则自动降级为网页版
if exist "%LOCALAPPDATA%\滴答滴\alarm-clock.exe" goto app

rem —— 网页版降级流程（需 Node 环境）——
cd /d "%~dp0"
curl -s -o nul -m 2 http://127.0.0.1:3001
if %errorlevel%==0 goto web_open

echo [滴答滴] 正在启动网页版服务（最小化窗口）...
start "DidaServer" /min cmd /c "npm run dev"
start "DidaApi" /min cmd /c "cd server && node index.js"
set /a tries=0
:wait
ping -n 2 127.0.0.1 >nul
curl -s -o nul -m 2 http://127.0.0.1:3001
if %errorlevel%==0 goto web_open
set /a tries+=1
if %tries% lss 30 goto wait
echo [滴答滴] 网页版启动失败：请先安装 Node.js 并执行过 npm install。
ping -n 21 127.0.0.1 >nul
exit /b 1

:web_open
start "" http://127.0.0.1:3001
echo [滴答滴] 网页版已在浏览器打开。
ping -n 2 127.0.0.1 >nul
exit /b 0

rem —— 程序版（安装版）——
:app
start "" "%LOCALAPPDATA%\滴答滴\alarm-clock.exe"
exit /b 0
