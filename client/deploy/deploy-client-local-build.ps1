#!/usr/bin/env pwsh
# ============================================================
# GFMS - Client Local Build + CapRover Auto Deploy
# ============================================================
# Local build -> package -> CapRover (no server-side build)
# Run from project root: .\client\deploy\deploy-client-local-build.ps1
# ============================================================

param(
    [string]$CaproverUrl = "",
    [string]$CaproverApp = "piliyandala-salesforce",
    [string]$AppToken = "dfe9734594846a959201d80fa7ad8a4a8293b1576c658b919882000212cc71c7",
    [string]$ApiUrl = ""
)

if (-not $CaproverUrl -or -not $AppToken -or -not $ApiUrl) {
    $configLoader = Join-Path (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent) "deploy\Load-DeployConfig.ps1"
    if (Test-Path $configLoader) {
        . $configLoader
        $cfg = Import-DeployConfig
        if (-not $CaproverUrl) { $CaproverUrl = $cfg.CaproverUrl }
        if (-not $AppToken) { $AppToken = $cfg.ClientAppToken }
        if (-not $CaproverApp) { $CaproverApp = $cfg.ClientApp }
        if (-not $ApiUrl) { $ApiUrl = $cfg.ApiUrl }
    }
}
if (-not $CaproverUrl) { $CaproverUrl = "https://captain.server.dartcodes.com" }
if (-not $ApiUrl) { $ApiUrl = "https://piliyandala-lanwa-salesforce-backend.server.dartcodes.com/api" }

$ErrorActionPreference = "Stop"
$ClientPath  = Split-Path $PSScriptRoot -Parent
$TarFile     = Join-Path $PSScriptRoot "client-prebuilt-deploy.tar"
$StageDir    = Join-Path $PSScriptRoot ".deploy-stage"
$AppUrl      = "https://$CaproverApp.server.dartcodes.com"

Write-Host ""
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  GFMS - Local Build and Deploy  " -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  App     : $CaproverApp"   -ForegroundColor Yellow
Write-Host "  Server  : $CaproverUrl"   -ForegroundColor Yellow
Write-Host "  API URL : $ApiUrl"        -ForegroundColor Yellow
Write-Host "  Live at : $AppUrl"        -ForegroundColor Yellow
Write-Host ""

if ([string]::IsNullOrWhiteSpace($AppToken)) {
    Write-Host "  [FAIL] Set CAPROVER_CLIENT_APP_TOKEN in deploy/.env.deploy or pass -AppToken" -ForegroundColor Red
    exit 1
}

# ---- STEP 1: Write .env.production -----------------------
Write-Host ""
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host "  STEP 1/4  Writing production environment"   -ForegroundColor White
Write-Host "---------------------------------------------" -ForegroundColor DarkGray

$envProdPath = Join-Path $ClientPath ".env.production"
@"
NEXT_PUBLIC_API_URL=$ApiUrl
NEXT_PUBLIC_ACCESS_TOKEN_EXPIRY_SECONDS=21600
NEXT_PUBLIC_REFRESH_TOKEN_EXPIRY_SECONDS=604800
NEXT_PUBLIC_CURRENCY_SYMBOL=Rs.
NEXT_PUBLIC_CURRENCY_CODE=LKR
NEXT_PUBLIC_DEFAULT_PAGE_SIZE=20
"@ | Set-Content -Path $envProdPath -Encoding UTF8
Write-Host "  [OK] .env.production written" -ForegroundColor Green
Write-Host "       $ApiUrl" -ForegroundColor DarkGray

# ---- STEP 2: Build Next.js locally -----------------------
Write-Host ""
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host "  STEP 2/4  Building Next.js locally"         -ForegroundColor White
Write-Host "            (This takes 1-3 minutes)"         -ForegroundColor DarkGray
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host ""

Push-Location $ClientPath
try {
    # Set process-level env var to override any local .env files during build
    $env:NEXT_PUBLIC_API_URL = $ApiUrl
    $buildStart = Get-Date
    npm run build
    if ($LASTEXITCODE -ne 0) {
        Write-Host ""
        Write-Host "  [FAIL] BUILD FAILED - check errors above" -ForegroundColor Red
        exit 1
    }
    $buildTime = [math]::Round(((Get-Date) - $buildStart).TotalSeconds, 0)
    Write-Host ""
    Write-Host "  [OK] Build done in ${buildTime}s" -ForegroundColor Green
} finally {
    Pop-Location
}

$standalonePath = Join-Path $ClientPath ".next\standalone"
$staticPath     = Join-Path $ClientPath ".next\static"
$publicPath     = Join-Path $ClientPath "public"

if (-not (Test-Path $standalonePath)) {
    Write-Host "  [FAIL] .next/standalone not found" -ForegroundColor Red
    Write-Host "  Ensure next.config.ts has: output: 'standalone'" -ForegroundColor Red
    exit 1
}
Write-Host "  [OK] Standalone output verified" -ForegroundColor Green

# ---- STEP 3: Package pre-built output --------------------
Write-Host ""
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host "  STEP 3/4  Packaging for CapRover"           -ForegroundColor White
Write-Host "---------------------------------------------" -ForegroundColor DarkGray

if (Test-Path $TarFile)  { Remove-Item $TarFile  -Force }
if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
New-Item -ItemType Directory -Path $StageDir | Out-Null

# Dockerfile (prebuilt - server just runs, no build)
Copy-Item (Join-Path $PSScriptRoot "Dockerfile.prebuilt") (Join-Path $StageDir "Dockerfile")
Copy-Item (Join-Path $PSScriptRoot "captain-definition") (Join-Path $StageDir "captain-definition")

# .next/standalone + .next/static
Write-Host "  Copying pre-built output..." -ForegroundColor DarkGray
$nextStageDir = Join-Path $StageDir ".next"
New-Item -ItemType Directory -Path $nextStageDir | Out-Null
Copy-Item $standalonePath (Join-Path $nextStageDir "standalone") -Recurse
Copy-Item $staticPath     (Join-Path $nextStageDir "static")     -Recurse
Copy-Item $publicPath     (Join-Path $StageDir "public")         -Recurse

# Remove local .env files from standalone (they contain localhost URLs)
# Next.js NEXT_PUBLIC_* vars are already baked into the JS bundle at build time
Remove-Item (Join-Path $nextStageDir "standalone\.env")            -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $nextStageDir "standalone\.env.production") -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $nextStageDir "standalone\.env.local")      -Force -ErrorAction SilentlyContinue
Write-Host "  [OK] Cleaned local .env files from package" -ForegroundColor DarkGray

# Create tar
Write-Host "  Creating tar archive..." -ForegroundColor DarkGray
tar -czf $TarFile -C $StageDir .
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [FAIL] tar creation failed" -ForegroundColor Red
    exit 1
}
Remove-Item $StageDir -Recurse -Force

$tarSizeMB = [math]::Round((Get-Item $TarFile).Length / 1MB, 1)
Write-Host "  [OK] Package ready: ${tarSizeMB} MB" -ForegroundColor Green

# ---- STEP 4: Upload to CapRover --------------------------
Write-Host ""
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host "  STEP 4/4  Uploading to CapRover"            -ForegroundColor White
Write-Host "---------------------------------------------" -ForegroundColor DarkGray
Write-Host ""

Push-Location $ClientPath
try {
    # Extract just the filename to pass to CapRover since we pushed location to PSScriptRoot
    
    npx -y caprover deploy `
        --caproverUrl      "$CaproverUrl" `
        --caproverApp      "$CaproverApp" `
        --appToken         "$AppToken" `
        --tarFile          "./deploy/client-prebuilt-deploy.tar"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  [FAIL] Upload failed" -ForegroundColor Red
        exit 1
    }
} finally {
    Pop-Location
}

# Cleanup
Remove-Item $TarFile     -Force -ErrorAction SilentlyContinue
Remove-Item $envProdPath -Force -ErrorAction SilentlyContinue

# ---- Done ------------------------------------------------
Write-Host ""
Write-Host "=============================================" -ForegroundColor Green
Write-Host "  [SUCCESS] DEPLOY COMPLETE!"                 -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Container starting (pre-built - ~30s)..."   -ForegroundColor Yellow
Write-Host ""
Write-Host "  App URL : $AppUrl"                          -ForegroundColor Cyan
Write-Host "  Monitor : $CaproverUrl/#/apps/details/$CaproverApp" -ForegroundColor Cyan
Write-Host ""

# Health check after 45s
Write-Host "  Waiting 45s for container to start..."      -ForegroundColor DarkGray
Start-Sleep -Seconds 45

try {
    $r = Invoke-WebRequest -Uri $AppUrl -TimeoutSec 20 -UseBasicParsing
    if ($r.Content -match "__NEXT_DATA__" -or $r.Content -match "_next/static") {
        Write-Host "  [OK] Next.js app is LIVE! (HTTP $($r.StatusCode))" -ForegroundColor Green
    } elseif ($r.StatusCode -eq 200) {
        Write-Host "  [OK] App responding (HTTP $($r.StatusCode))" -ForegroundColor Green
    }
    Write-Host "  Visit: $AppUrl" -ForegroundColor Cyan
} catch {
    Write-Host "  [WARN] Visit manually: $AppUrl" -ForegroundColor Yellow
}
Write-Host ""
