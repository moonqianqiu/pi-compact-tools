# 启动隔离 lab：本地 mock provider + Pi TUI，不读取或修改主 ~/.pi。
# 兼容 Windows PowerShell 5.1 与 PowerShell 7。
[CmdletBinding()]
param(
    [int]$Port = 43123,
    [string]$Prompt = "",
    [switch]$NoLaunch,
    [switch]$Check
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$lab = Join-Path $root ".pi-lab"
$agent = Join-Path $lab "agent"
$cli = Join-Path $lab "node_modules\@earendil-works\pi-coding-agent\dist\cli.js"
$mock = Join-Path $root "scripts\mock-provider.mjs"
$setup = Join-Path $root "scripts\setup-mock-lab.mjs"

if (-not (Test-Path -LiteralPath $cli)) {
    throw "Lab Pi is not installed. Run scripts\setup-lab.ps1 -PiVersion latest first."
}

$env:PI_MOCK_PORT = "$Port"
node $setup | Out-Host

$outLog = Join-Path $lab "mock-provider.out.log"
$errLog = Join-Path $lab "mock-provider.err.log"
$node = (Get-Command node -ErrorAction Stop).Source
$server = Start-Process -FilePath $node `
    -ArgumentList @("`"$mock`"", "--port", "$Port") `
    -WorkingDirectory $root `
    -PassThru `
    -WindowStyle Hidden `
    -RedirectStandardOutput $outLog `
    -RedirectStandardError $errLog

try {
    $ready = $false
    for ($i = 0; $i -lt 50; $i++) {
        Start-Sleep -Milliseconds 200
        try {
            $null = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 1
            $ready = $true
            break
        }
        catch {
            if ($server.HasExited) { break }
        }
    }
    if (-not $ready) {
        $detail = if (Test-Path -LiteralPath $errLog) { Get-Content -LiteralPath $errLog -Raw } else { "" }
        throw "Mock provider did not become ready on port $Port.`n$detail"
    }

    Write-Host "Mock provider: http://127.0.0.1:$Port/v1"
    Write-Host "Agent dir:     $agent"
    Write-Host ""
    Write-Host "Scenarios: read-sequential, read-burst, search-scope, limits, grep-lines, mixed, error, single-read"
    Write-Host "Example prompt: scenario: search-scope"
    Write-Host ""

    if ($NoLaunch) {
        Write-Host "Mock provider is running (PID $($server.Id)). Press Ctrl+C to stop."
        Wait-Process -Id $server.Id
        return
    }

    if ($Check) {
        Write-Host "Mock provider check passed."
        return
    }

    $env:PI_CODING_AGENT_DIR = $agent
    $env:PI_MOCK_PORT = "$Port"
    Push-Location $lab
    try {
        $piArgs = @($cli, "--model", "mock/mock-tool")
        if ($Prompt) { $piArgs += $Prompt }
        & node @piArgs
    }
    finally {
        Pop-Location
    }
}
finally {
    if ($server -and -not $server.HasExited) {
        Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
    }
}
