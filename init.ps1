# jbskeleton 初始化脚本 (Windows PowerShell)
# 用法: .\init.ps1

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

function Write-Step($msg) { Write-Host "`n==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "  [!] $msg" -ForegroundColor Yellow }
function Write-Err($msg)  { Write-Host "  [X] $msg" -ForegroundColor Red }

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  jbskeleton 项目初始化" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan

# ---------- 1. 环境检查 ----------
Write-Step "检查运行环境"

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  Write-Err "未找到 Node.js，请先安装 22 以上版本: https://nodejs.org/"
  exit 1
}
$nodeVersion = (node --version).TrimStart('v')
$nodeMajor = [int]($nodeVersion.Split('.')[0])
if ($nodeMajor -lt 22) {
  Write-Err "Node.js 版本为 $nodeVersion，需要 22 或更高"
  exit 1
}
Write-Ok "Node.js $nodeVersion"

$yarnCmd = Get-Command yarn -ErrorAction SilentlyContinue
if (-not $yarnCmd) {
  Write-Warn "未找到 yarn，正在安装..."
  npm install -g yarn
  if ($LASTEXITCODE -ne 0) { Write-Err "yarn 安装失败，请手动执行 npm install -g yarn"; exit 1 }
}
Write-Ok "yarn $(yarn --version)"

# ---------- 2. 交互配置 ----------
Write-Step "项目配置"

$defaultName = Split-Path $root -Leaf
$projectName = Read-Host "项目名称（用作数据库名，只用小写字母数字下划线）[$defaultName]"
if ([string]::IsNullOrWhiteSpace($projectName)) { $projectName = $defaultName }
$projectName = $projectName.Trim() -replace '[^A-Za-z0-9_]', '_'

$appTitle = Read-Host "后台标题 [$projectName Admin]"
if ([string]::IsNullOrWhiteSpace($appTitle)) { $appTitle = "$projectName Admin" }

$apiPort = Read-Host "后端 API 端口 [16021]"
if ([string]::IsNullOrWhiteSpace($apiPort)) { $apiPort = '16021' }

$webPort = Read-Host "前端端口 [5181]"
if ([string]::IsNullOrWhiteSpace($webPort)) { $webPort = '5181' }

$mongoHost = Read-Host "MongoDB 地址 [127.0.0.1:27017]"
if ([string]::IsNullOrWhiteSpace($mongoHost)) { $mongoHost = '127.0.0.1:27017' }

$mongoUrl = "mongodb://$mongoHost/$projectName"
$jwtSecret = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 40 | ForEach-Object { [char]$_ })

Write-Host ""
Write-Host "  项目名称  : $projectName"
Write-Host "  后台标题  : $appTitle"
Write-Host "  API 端口  : $apiPort"
Write-Host "  前端端口  : $webPort"
Write-Host "  数据库    : $mongoUrl"
Write-Host "  JWT 密钥  : 已随机生成"
Write-Host ""
$confirm = Read-Host "确认以上配置? (Y/n)"
if ($confirm -eq 'n' -or $confirm -eq 'N') { Write-Warn "已取消，请重新运行脚本"; exit 0 }

# ---------- 3. 写配置文件 ----------
Write-Step "写入环境配置"

$serverEnv = Join-Path $root 'koa-server\.env.development'
if (-not (Test-Path -LiteralPath $serverEnv)) { Copy-Item -LiteralPath (Join-Path $root 'koa-server/.env.example') -Destination $serverEnv }
$content = Get-Content $serverEnv -Raw -Encoding UTF8
$content = $content -replace '(?m)^MONGO_URL=.*$', "MONGO_URL=$mongoUrl"
$content = $content -replace '(?m)^PORT=.*$',      "PORT=$apiPort"
$content = $content -replace '(?m)^JWT_SECRET=.*$', "JWT_SECRET=$jwtSecret"
[System.IO.File]::WriteAllText($serverEnv, $content, (New-Object System.Text.UTF8Encoding($false)))
Write-Ok "koa-server\.env.development"

$adminEnv = Join-Path $root 'jb-admin\.env.development'
$content = Get-Content $adminEnv -Raw -Encoding UTF8
$content = $content -replace "(?m)^VITE_APP_BASE_API\s*=.*$", "VITE_APP_BASE_API = 'http://localhost:$apiPort'"
$content = $content -replace "(?m)^VITE_APP_TITLE\s*=.*$",    "VITE_APP_TITLE = '$appTitle'"
[System.IO.File]::WriteAllText($adminEnv, $content, (New-Object System.Text.UTF8Encoding($false)))
Write-Ok "jb-admin\.env.development"

# ---------- 4. 安装依赖 ----------
Write-Step "安装后端依赖（可能需要几分钟）"
Push-Location (Join-Path $root 'koa-server')
yarn install
if ($LASTEXITCODE -ne 0) { Pop-Location; Write-Err "后端依赖安装失败"; exit 1 }
Pop-Location
Write-Ok "koa-server 依赖就绪"

Write-Step "安装前端依赖（可能需要几分钟）"
Push-Location (Join-Path $root 'jb-admin')
yarn install
if ($LASTEXITCODE -ne 0) { Pop-Location; Write-Err "前端依赖安装失败"; exit 1 }
Pop-Location
Write-Ok "jb-admin 依赖就绪"

# ---------- 5. 生成启动脚本 ----------
Write-Step "生成启动脚本"

@"
@echo off
cd /d "%~dp0koa-server"
yarn dev
"@ | Set-Content -Path (Join-Path $root 'start-backend.bat') -Encoding ASCII

@"
@echo off
cd /d "%~dp0jb-admin"
yarn dev --port $webPort
"@ | Set-Content -Path (Join-Path $root 'start-frontend.bat') -Encoding ASCII

Write-Ok "start-backend.bat / start-frontend.bat"

# ---------- 完成 ----------
Write-Host ""
Write-Host "======================================" -ForegroundColor Green
Write-Host "  初始化完成" -ForegroundColor Green
Write-Host "======================================" -ForegroundColor Green
Write-Host ""
Write-Host "启动（建议开两个终端）:"
Write-Host "  start-backend.bat    ->  http://localhost:$apiPort"
Write-Host "  start-frontend.bat   ->  http://localhost:$webPort/admin/"
Write-Host ""
Write-Host "默认账号: admin / JbAdmin@2026   （首次启动后端时自动创建，登录后请立刻改密码）"
Write-Host ""
Write-Host "下一步:"
Write-Host "  - 确认 MongoDB 已启动"
Write-Host "  - 登录后立刻改默认密码；生产环境换掉 JWT_SECRET"
Write-Host "  - 参考 .claude/skills/jb-init-project 清理示例代码"
Write-Host ""
