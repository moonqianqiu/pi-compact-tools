# 初始化隔离实验室：默认复用仓库根目录的 Pi 宿主，agent 目录指向 .pi-lab/agent。
# 不读写系统 ~/.pi。
[CmdletBinding()]
param(
    [switch]$WithComparisonPlugins
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$lab = Join-Path $root ".pi-lab"
$agent = Join-Path $lab "agent"

New-Item -ItemType Directory -Force -Path $lab, $agent | Out-Null

$manifest = Join-Path $lab "package.json"
@'
{
  "name": "pi-lab",
  "private": true,
  "version": "0.0.0"
}
'@ | Set-Content -LiteralPath $manifest -Encoding utf8

$cli = Join-Path $root "node_modules\@earendil-works\pi-coding-agent\dist\cli.js"
if (-not (Test-Path -LiteralPath $cli)) {
    throw "Pi is not installed in the repository root. Run npm ci first."
}

if ($WithComparisonPlugins) {
    # 只装对比插件；peer 的 Pi 从仓库根目录解析，避免在 lab 里再装一套。
    Push-Location $lab
    try {
        npm install `
            "@nicknisi/pi-compact-tools@0.3.6" `
            "pi-compact-tools@0.18.0" `
            "@saifymatteo/pi-compact-tools@0.1.10" `
            "@schovest/pi-compact-display@0.2.3" `
            --no-save --no-package-lock --legacy-peer-deps `
            --no-audit --no-fund
    }
    finally {
        Pop-Location
    }
}

$env:PI_CODING_AGENT_DIR = $agent
Write-Host "pi version:"
node $cli --version
Write-Host "installed packages in isolated agent dir:"
node $cli list
Write-Host ""
Write-Host "Lab ready. Probe example:"
Write-Host "  cd `"$lab`""
Write-Host "  node ..\scripts\probe-render.mjs ..\dist\index.js"
