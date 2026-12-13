# 初始化隔离实验室：本地安装 Pi 宿主，agent 目录指向 .pi-lab/agent。
# 不读写系统 ~/.pi。
[CmdletBinding()]
param(
    [string]$PiVersion = "latest",
    [switch]$WithComparisonPlugins
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$lab = Join-Path $root ".pi-lab"
$agent = Join-Path $lab "agent"

New-Item -ItemType Directory -Force -Path $lab, $agent | Out-Null

$manifest = Join-Path $lab "package.json"
if (-not (Test-Path -LiteralPath $manifest)) {
    @'
{
  "name": "pi-lab",
  "private": true,
  "version": "0.0.0"
}
'@ | Set-Content -LiteralPath $manifest -Encoding utf8
}

Push-Location $lab
try {
    npm install "@earendil-works/pi-coding-agent@$PiVersion" --no-audit --no-fund

    if ($WithComparisonPlugins) {
        npm install `
            "@nicknisi/pi-compact-tools@0.3.6" `
            "pi-compact-tools@0.18.0" `
            "@saifymatteo/pi-compact-tools@0.1.10" `
            "@schovest/pi-compact-display@0.2.3" `
            --no-audit --no-fund
    }

    $env:PI_CODING_AGENT_DIR = $agent
    $cli = Join-Path $lab "node_modules\@earendil-works\pi-coding-agent\dist\cli.js"
    Write-Host "pi version:"
    node $cli --version
    Write-Host "installed packages in isolated agent dir:"
    node $cli list
    Write-Host ""
    Write-Host "Lab ready. Probe example:"
    Write-Host "  cd `"$lab`""
    Write-Host "  node ..\scripts\probe-render.mjs `"@nicknisi/pi-compact-tools`""
}
finally {
    Pop-Location
}
