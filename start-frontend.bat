@echo off
setlocal
cd /d "%~dp0jb-admin"
set "PATH=%~dp0.tools\node_modules\node-win-x64\bin;%PATH%"
node node_modules/vite/bin/vite.js
