$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$repoRoot = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")
Set-Location -LiteralPath $repoRoot.Path

$tsxCli = Join-Path $repoRoot.Path "node_modules\tsx\dist\cli.mjs"
if (-not (Test-Path -LiteralPath $tsxCli)) {
  throw "Missing local tsx CLI. Run npm install before starting the dev server."
}

Write-Host "Starting Local AI Workbench dev server from $($repoRoot.Path)"
Write-Host "Press Ctrl+C to stop. This PowerShell launcher avoids the cmd.exe batch termination prompt."

& node $tsxCli "src/server/index.ts" "--dev"
