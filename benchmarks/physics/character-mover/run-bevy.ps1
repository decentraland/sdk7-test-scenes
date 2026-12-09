param(
  [Parameter(Mandatory)][string]$Lab,
  [Parameter(Mandatory)][string]$Preview,
  [Parameter(Mandatory)][string]$Headless,
  [Parameter(Mandatory)][string]$ClientVersion,
  [Parameter(Mandatory)][string]$Output,
  [int]$Port = 18687
)

$ErrorActionPreference = 'Stop'
$Lab = (Resolve-Path -LiteralPath $Lab).Path
$Preview = (Resolve-Path -LiteralPath $Preview).Path
$Headless = (Resolve-Path -LiteralPath $Headless).Path
$Output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
if (Test-Path -LiteralPath $Output) { throw 'Output exists; choose a fresh path.' }
$cli = Join-Path $Lab 'node_modules/@dcl/sdk-commands/dist/index.js'
$node = (Get-Command node.exe).Source
$realm = "http://127.0.0.1:$Port"
$logDir = Join-Path (Split-Path -Parent $Output) ("box3d-bevy-logs-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $logDir | Out-Null
$serverError = Join-Path $logDir 'preview-error.log'
$clientLog = Join-Path $logDir 'client.log'
$clientError = Join-Path $logDir 'client-error.log'
$previousRustLog = $env:RUST_LOG
$env:RUST_LOG = 'info'
$server = $null
$client = $null
try {
  $server = Start-Process $node -ArgumentList ('"{0}" start --skip-build --no-watch --no-client --port {1}' -f $cli,$Port) `
    -WorkingDirectory $Preview -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $logDir 'preview.log') -RedirectStandardError $serverError
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    if ($server.HasExited) { break }
    try { $null = Invoke-RestMethod "$realm/about" -TimeoutSec 1; $ready = $true; break }
    catch { Start-Sleep -Milliseconds 400 }
  }
  if (-not $ready) { Get-Content -LiteralPath $serverError -Tail 10; throw "Preview unavailable. Logs: $logDir" }

  $client = Start-Process $Headless -ArgumentList "--realm $realm --preview --position 95,-11 --timeout 65" `
    -WorkingDirectory (Split-Path -Parent $Headless) -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $clientLog -RedirectStandardError $clientError
  $deadline = [DateTime]::UtcNow.AddSeconds(70)
  do {
    $rows = @(Select-String -Path $clientLog,$clientError -Pattern '\[box3d-bevy\] (\{.*\})' | ForEach-Object {
      $json = [regex]::Replace($_.Matches[0].Groups[1].Value, '\x1b\[[0-9;]*m', '')
      if ($json.StartsWith('{\"')) { $json = ConvertFrom-Json ('"' + $json + '"') }
      $json | ConvertFrom-Json
    })
    if ($rows.Count -ge 11 -or @($rows | Where-Object status -eq 'fail').Count) { break }
    Start-Sleep -Milliseconds 450
  } while (-not $client.HasExited -and [DateTime]::UtcNow -lt $deadline)

  if ($rows.Count -ne 11 -or @($rows | Where-Object status -ne 'pass').Count) {
    $rows | Select-Object id,status,detail | Format-Table -AutoSize
    throw "Bevy did not pass all probe workloads. Logs: $logDir"
  }
  $report = [ordered]@{
    client = $ClientVersion
    source = (& git -C $Lab rev-parse HEAD)
    parcel = '95,-11'
    mode = 'local preview, native Bevy headless client'
    results = $rows
  }
  [System.IO.File]::WriteAllText($Output, ($report | ConvertTo-Json -Depth 15), [System.Text.UTF8Encoding]::new($false))
  "Saved $($rows.Count) Bevy workloads to $Output"
} finally {
  foreach ($process in @($client, $server)) {
    if ($process -and -not $process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
  }
  $env:RUST_LOG = $previousRustLog
}
