@echo off
chcp 65001 >nul
cd /d "%~dp0"
node tools/publish.mjs --preview %*
set "result=%errorlevel%"
pause
exit /b %result%
