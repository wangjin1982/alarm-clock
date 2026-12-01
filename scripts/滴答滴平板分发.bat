@echo off
chcp 936 >nul
title 滴答滴 - 平板分发
cd /d "%~dp0.."

if not exist "release\滴答滴_3.0.0_arm64.apk" (
    echo [滴答滴] 未找到 APK，请先构建安装版。
    ping -n 6 127.0.0.1 >nul
    exit /b 1
)

echo [滴答滴] 启动局域网分发服务（4180 端口）...
echo [滴答滴] 平板浏览器打开下面地址，点击 APK 下载安装（允许未知来源）。
node server/distribute.js
pause
