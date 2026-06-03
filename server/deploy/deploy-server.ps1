#!/usr/bin/env pwsh
# ============================================================
# GFMS - Server Package + CapRover Auto Deploy
# ============================================================
# Packages the server source code and deploys to CapRover
# Run from terminal: .\server\deploy\deploy-server.ps1
# ============================================================

param(
    [string]$CaproverUrl = "https://captain.server.dartcodes.com",
    [string]$CaproverApp = "piliyandala-lanwa-salesforce-backend",
    # Prefer -AppToken param or deploy/.env.deploy (via deploy/deploy.ps1)
    [string]$AppToken = "8a719800d8c2d178b1278886ea002c2ea5ba092cae355e991a0d93eba27a59b6",
    [string]$Password = ""
)

if (-not $CaproverUrl -or -not $AppToken) {
    $configLoader = Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) "deploy\Load-DeployConfig.ps1"
    if (Test-Path $configLoader) {
        . $configLoader
        $cfg = Import-DeployConfig
        if (-not $CaproverUrl) { $CaproverUrl = $cfg.CaproverUrl }
        if (-not $AppToken) { $AppToken = $cfg.ServerAppToken }
        if (-not $CaproverApp) { $CaproverApp = $cfg.ServerApp }
    }
}
if (-not $CaproverUrl) { $CaproverUrl = "https://captain.server.dartcodes.com" }

$ErrorActionPreference = "Stop"
$ServerPath  = Split-Path $PSScriptRoot -Parent
$TarFile     = Join-Path $PSScriptRoot "server-deploy.tar"
$StageDir    = Join-Path $PSScriptRoot ".deploy-stage"
$AppUrl      = "https://$CaproverApp.server.dartcodes.com"

Write-Host ""
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  GFMS - Server Package and Deploy  "          -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  App     : $CaproverApp"   -ForegroundColor Yellow
Write-Host "  Server  : $CaproverUrl"   -ForegroundColor Yellow
Write-Host "  Live at : $AppUrl/api/health" -ForegroundColor Yellow
Write-Host ""

# ---- STEP 1: Package source code -------------------------
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host "  STEP 1/2  Packaging for CapRover"           -ForegroundColor White
Write-Host "---------------------------------------------" -ForegroundColor DarkGray

if (Test-Path $TarFile)  { Remove-Item $TarFile  -Force }
if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
New-Item -ItemType Directory -Path $StageDir | Out-Null

Write-Host "  Copying source files..." -ForegroundColor DarkGray

# Copy directories
$folders = @('agents', 'assets', 'config', 'controllers', 'docs', 'mcp', 'middleware', 'migrations', 'models', 'routes', 'scripts', 'seeds', 'services', 'utils')
foreach ($f in $folders) {
    $src = Join-Path $ServerPath $f
    if (Test-Path $src) {
        Copy-Item $src (Join-Path $StageDir $f) -Recurse
    }
}

# Copy explicit files
$files = @('package.json', 'app.js', 'server.js', 'start-dev.js', 'docker-entrypoint.sh', 'Dockerfile', 'update_db.sql', '.dockerignore')
foreach ($f in $files) {
    $src = Join-Path $ServerPath $f
    if (Test-Path $src) {
        Copy-Item $src (Join-Path $StageDir $f)
    }
}

# Also copy captain-definition
Copy-Item (Join-Path $PSScriptRoot "captain-definition") (Join-Path $StageDir "captain-definition")

# Linux containers require LF in shell scripts (CRLF breaks shebang → "no such file or directory")
$entrypointPath = Join-Path $StageDir "docker-entrypoint.sh"
if (Test-Path $entrypointPath) {
    $lf = [System.Text.UTF8Encoding]::new($false)
    $text = [System.IO.File]::ReadAllText($entrypointPath) -replace "`r`n", "`n" -replace "`r", "`n"
    [System.IO.File]::WriteAllText($entrypointPath, $text, $lf)
}

# Create tar
Write-Host "  Creating tar archive..." -ForegroundColor DarkGray
Push-Location $StageDir
try {
    tar -czf $TarFile .
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  [FAIL] tar creation failed" -ForegroundColor Red
        exit 1
    }
} finally {
    Pop-Location
}
Remove-Item $StageDir -Recurse -Force

$tarSizeMB = [math]::Round((Get-Item $TarFile).Length / 1MB, 2)
Write-Host "  [OK] Package ready: ${tarSizeMB} MB" -ForegroundColor Green

# ---- STEP 2: Upload to CapRover --------------------------
Write-Host ""
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host "  STEP 2/2  Uploading to CapRover"            -ForegroundColor White
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host ""

if ([string]::IsNullOrWhiteSpace($AppToken) -and [string]::IsNullOrWhiteSpace($Password)) {
    Write-Host "  [FAIL] Set CAPROVER_SERVER_APP_TOKEN in deploy/.env.deploy or pass -AppToken" -ForegroundColor Red
    exit 1
}

Push-Location $ServerPath
try {
    $TarFileName = Split-Path $TarFile -Leaf
    
    if ([string]::IsNullOrWhiteSpace($AppToken) -and -not [string]::IsNullOrWhiteSpace($Password)) {
        Write-Host "  [INFO] Using Admin Password to authenticate. Live build logs will stream directly to this terminal!" -ForegroundColor Cyan
        npx -y caprover deploy `
            --caproverUrl      "$CaproverUrl" `
            --caproverApp      "$CaproverApp" `
            --caproverPassword "$Password" `
            --tarFile          "./deploy/$TarFileName"
    } else {
        npx -y caprover deploy `
            --caproverUrl      "$CaproverUrl" `
            --caproverApp      "$CaproverApp" `
            --appToken         "$AppToken" `
            --tarFile          "./deploy/$TarFileName"
    }
        
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  [FAIL] Upload failed" -ForegroundColor Red
        exit 1
    }
} finally {
    Pop-Location
}

# Cleanup
Remove-Item $TarFile -Force -ErrorAction SilentlyContinue

# ---- Done ------------------------------------------------
Write-Host ""
Write-Host "=============================================" -ForegroundColor Green
Write-Host "  [SUCCESS] DEPLOY COMPLETE!"                 -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Container is building remotely... "         -ForegroundColor Yellow
Write-Host "  It may take 1-3 minutes before coming online." -ForegroundColor Yellow
Write-Host ""
Write-Host "  Health API: $AppUrl/api/health"              -ForegroundColor Cyan
Write-Host "  Monitor   : $CaproverUrl/#/apps/details/$CaproverApp" -ForegroundColor Cyan
Write-Host ""
