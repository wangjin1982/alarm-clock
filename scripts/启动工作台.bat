@echo off
chcp 936 >nul
title 滴答滴 - 启动器
cd /d "%~dp0"

rem 主服务（3001）已在运行则跳过启动
curl -s -o nul -m 2 http://127.0.0.1:3001
if %errorlevel%==0 goto server_ok

echo [滴答滴] 正在启动主服务（最小化窗口；关闭那个窗口即停止服务）...
start "DidaServer" /min cmd /c "npm run dev"

:server_ok
rem 网易云本地服务（3900，扫码登录用）已在运行则跳过
curl -s -o nul -m 2 http://127.0.0.1:3900/api/ping
if %errorlevel%==0 goto api_ok

start "DidaApi" /min cmd /c "cd server && node index.js"

:api_ok
rem 等待主服务就绪（最多约 60 秒）
set /a tries=0
:wait
ping -n 2 127.0.0.1 >nul
curl -s -o nul -m 2 http://127.0.0.1:3001
if %errorlevel%==0 goto open
set /a tries+=1
if %tries% lss 30 goto wait

echo [滴答滴] 服务启动失败：请确认已安装 Node.js 并在本目录执行过 npm install。
rem 无键盘环境下用等待代替 pause，避免挂死；真实双击时同样只等 20 秒
ping -n 21 127.0.0.1 >nul
exit /b 1

:open
start "" http://127.0.0.1:3001
echo [滴答滴] 已在浏览器打开工作台（http://127.0.0.1:3001）。
echo [滴答滴] 提示：使用期间请不要关闭最小化的两个服务窗口。
ping -n 3 127.0.0.1 >nul
exit /b 0
