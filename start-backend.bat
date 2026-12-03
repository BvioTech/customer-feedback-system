@echo off
setlocal
cd /d "%~dp0koa-server"
set "PATH=%~dp0.tools\node_modules\node-win-x64\bin;%PATH%"
node node_modules/nodemon/bin/nodemon.js app.js
