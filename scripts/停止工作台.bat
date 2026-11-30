@echo off
chcp 936 >nul
title Jinger 陪课工作台 - 停止
cd /d "%~dp0"

rem 第一优先：按窗口标题杀（正常启动的服务窗口）
taskkill /FI "WINDOWTITLE eq JingerWorkbenchServer*" /T /F >nul 2>&1

rem 兜底：按端口找监听进程强杀（防孤儿 node 僵尸占用 3001）
for /f "tokens=5" %%p in ('netstat -ano ^| findstr :3001 ^| findstr LISTENING') do (
    taskkill /PID %%p /T /F >nul 2>&1
)

echo [Jinger] 本地服务已停止（端口 3001 已释放；如仍占用请再执行一次）。
ping -n 2 127.0.0.1 >nul
exit /b 0
