param(
  [Parameter(Mandatory)][string]$Lab,
  [Parameter(Mandatory)][string]$LabPreview,
  [Parameter(Mandatory)][string]$Box3DPreview,
  [Parameter(Mandatory)][string]$Bevy,
  [Parameter(Mandatory)][string]$ClientVersion,
  [Parameter(Mandatory)][string]$Deployment,
  [Parameter(Mandatory)][string]$Output,
  [int]$Port = 18745,
  [string]$Headless,
  [string]$AuthoritativePreview,
  [switch]$OnlyAuthority
)

$ErrorActionPreference = 'Stop'
$Lab = (Resolve-Path -LiteralPath $Lab).Path
$LabPreview = (Resolve-Path -LiteralPath $LabPreview).Path
$Box3DPreview = (Resolve-Path -LiteralPath $Box3DPreview).Path
$Bevy = (Resolve-Path -LiteralPath $Bevy).Path
$Output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
if (Test-Path -LiteralPath $Output) { throw 'Output exists; choose a fresh path.' }
if ([bool]$Headless -ne [bool]$AuthoritativePreview) { throw 'Pass both -Headless and -AuthoritativePreview or omit both.' }
if ($OnlyAuthority -and !$Headless) { throw 'The authority-only run requires an authoritative preview and the headless server.' }
if ($Headless) {
  $Headless = (Resolve-Path -LiteralPath $Headless).Path
  $AuthoritativePreview = (Resolve-Path -LiteralPath $AuthoritativePreview).Path
}
$logs = Join-Path (Split-Path -Parent $Output) ('box3d-windowed-' + [guid]::NewGuid())
$null = New-Item -ItemType Directory -Path $logs
$node = (Get-Command node.exe).Source
$realm = "http://127.0.0.1:$Port"
$fps = 60
$sourceRevision = & git -C $Lab rev-parse HEAD
$sourceBundle = (Get-FileHash -LiteralPath (Join-Path $Lab 'bin/index.js') -Algorithm SHA256).Hash
$sourceMeta = 'https://worlds-content-server.decentraland.zone/world/sdk7testscenes.dcl.eth/scenes?x1=95&x2=95&y1=-11&y2=-11'
$public = @( (Invoke-RestMethod -Uri $sourceMeta -TimeoutSec 20).scenes | Where-Object entityId -eq $Deployment )
if ($public.Count -ne 1 -or $public[0].entity.metadata.display.title -ne 'Ground Navigation Lab' -or
    '95,-11' -notin $public[0].entity.pointers) { throw 'The public reference does not match the active Ground Navigation Lab at 95,-11.' }

function Read-Manifest($preview, $backend, $authority) {
  $manifest = Get-Content -LiteralPath (Join-Path $preview 'box3d-windowed-manifest.json') -Raw | ConvertFrom-Json
  if ($manifest.labRevision -ne $sourceRevision -or $manifest.labBundleSha256 -ne $sourceBundle -or
      $manifest.backend -ne $backend -or $manifest.authoritative -ne $authority -or
      $manifest.bundleSha256 -ne (Get-FileHash -LiteralPath (Join-Path $preview $manifest.entry) -Algorithm SHA256).Hash) {
    throw "Preview does not match the expected source, backend and bundle: $preview"
  }
  $manifest
}
$aManifest = Read-Manifest $LabPreview 'lab' $false
$bManifest = Read-Manifest $Box3DPreview 'box3d' $false
if ($aManifest.labInputsSha256 -ne $bManifest.labInputsSha256 -or $aManifest.wasmSha256 -ne $bManifest.wasmSha256 -or
    $aManifest.actors -ne $bManifest.actors) { throw 'The two previews do not share the same source, artifacts and NPC count.' }
if ($AuthoritativePreview) {
  $authManifest = Read-Manifest $AuthoritativePreview 'box3d' $true
  if ($authManifest.labInputsSha256 -ne $bManifest.labInputsSha256 -or $authManifest.actors -ne $bManifest.actors -or
      $authManifest.wasmSha256 -ne $bManifest.wasmSha256) { throw 'Authoritative preview uses different Lab inputs.' }
}

if (-not ('BevyClientArea' -as [type])) {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class BevyClientArea {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window, out Rect size);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr window);
}
'@
}

function Read-Metrics([string]$log) {
  foreach ($line in Get-Content -LiteralPath $log) {
    if ($line -match 'LOG ("\[box3d-windowed\].*")\s*$') {
      $message = ConvertFrom-Json -InputObject $Matches[1]
      $message.Substring('[box3d-windowed] '.Length) | ConvertFrom-Json
    } elseif ($line -match '\[box3d-windowed\] (\{.*\})\s*$') {
      $Matches[1] | ConvertFrom-Json
    }
  }
}

function Measure-Quantiles($values) {
  $sorted = @($values | Sort-Object)
  if (!$sorted.Count) { throw 'A required measurement has no values.' }
  [ordered]@{
    samples = $sorted.Count
    p50 = $sorted[[int][Math]::Ceiling($sorted.Count * 0.5) - 1]
    p95 = $sorted[[int][Math]::Ceiling($sorted.Count * 0.95) - 1]
    max = $sorted[-1]
  }
}

function Read-Adapter([string]$log) {
  $adapter = Select-String -LiteralPath $log -Pattern 'AdapterInfo \{ name: "([^"]+)", .*?driver_info: "([^"]+)", backend: (\w+)' | Select-Object -First 1
  if (!$adapter -or $adapter.Matches[0].Groups[3].Value -ne 'Vulkan') { throw "No Vulkan adapter was found in the measurement log: $log" }
  [ordered]@{
    name = $adapter.Matches[0].Groups[1].Value
    driver = $adapter.Matches[0].Groups[2].Value
    backend = $adapter.Matches[0].Groups[3].Value
  }
}

function Invoke-WindowRun([string]$preview, [string]$name, [bool]$authoritative) {
  $cli = Join-Path $preview 'node_modules/@dcl/sdk-commands/dist/index.js'
  $clientLog = Join-Path $logs "$name-client.log"
  $csv = Join-Path $logs "$name-frames.csv"
  $serverLog = Join-Path $logs "$name-authority.log"
  $serverError = Join-Path $logs "$name-authority-error.log"
  $previewServer = $client = $authority = $null
  $size = $null
  try {
    $previewArgs = '"{0}" start --skip-build --no-watch --no-client --port {1}' -f $cli,$Port
    if ($authoritative) { $previewArgs += ' --no-server' }
    $previewServer = Start-Process $node -ArgumentList $previewArgs `
      -WorkingDirectory $preview -WindowStyle Hidden -PassThru `
      -RedirectStandardOutput (Join-Path $logs "$name-preview.log") -RedirectStandardError (Join-Path $logs "$name-preview-error.log")
    $ready = $false
    foreach ($attempt in 1..40) {
      if ($previewServer.HasExited) { break }
      try { $null = Invoke-RestMethod "$realm/about" -TimeoutSec 1; $ready = $true; break }
      catch { Start-Sleep -Milliseconds 400 }
    }
    if (!$ready) { throw "SDK7 preview unavailable. Logs: $logs" }

    if ($authoritative) {
      $authority = Start-Process $Headless -ArgumentList "--realm $realm --preview --server-mode --position 95,-11 --timeout 150" `
        -WorkingDirectory (Split-Path -Parent $Headless) -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput $serverLog -RedirectStandardError $serverError
    }
    $client = Start-Process $Bevy -ArgumentList (
      '--realm {0} --preview --position 95,-11 --autopilot --ff=-* --scene_log_to_console --bevy-variants-url off --fps {1} --vsync false --csv "{2}" --log-file "{3}"' -f
      $realm, $fps, $csv, $clientLog
    ) -WorkingDirectory (Split-Path -Parent $Bevy) -WindowStyle Normal -PassThru `
      -RedirectStandardOutput (Join-Path $logs "$name-client-out.log") -RedirectStandardError (Join-Path $logs "$name-client-error.log")
    $deadline = [DateTime]::UtcNow.AddSeconds(150)
    while (!$client.HasExited -and [DateTime]::UtcNow -lt $deadline) {
      $client.Refresh()
      if ((Test-Path -LiteralPath $clientLog) -and (Select-String -LiteralPath $clientLog -Quiet -Pattern '\[\[95, -11\][^]]*\] ERROR \[Error')) {
        throw "The benchmark scene reported an error. Logs: $logs"
      }
      # The native window is created and HiDPI-sized before autopilot writes measured frames.
      if ($client.MainWindowHandle -ne [IntPtr]::Zero -and (Test-Path -LiteralPath $csv) -and
          (Get-Item -LiteralPath $csv).Length -gt 0) {
        $bounds = [BevyClientArea+Rect]::new()
        if ([BevyClientArea]::GetClientRect($client.MainWindowHandle, [ref]$bounds)) {
          $current = ($bounds.Right - $bounds.Left), ($bounds.Bottom - $bounds.Top), [BevyClientArea]::GetDpiForWindow($client.MainWindowHandle)
          if ($size -and ($size -join ',') -ne ($current -join ',')) { throw "Bevy window size changed during measurement. Logs: $logs" }
          $size = $current
        }
      }
      if ($authority -and $authority.HasExited) { throw "The local authoritative process exited. Logs: $logs" }
      Start-Sleep -Milliseconds 750
    }
    if (!$client.HasExited -or $client.ExitCode -ne 0) { throw "Windowed Bevy did not finish with exit code zero. Logs: $logs" }
    if (!$size) { throw "No window dimensions were observed. Logs: $logs" }
    $frames = @(Import-Csv -LiteralPath $csv)
    if ($frames.Count -lt 1000) { throw "Insufficient renderer frame samples: $($frames.Count). Logs: $logs" }
    $cpu = @($frames | ForEach-Object { [double]$_.'CPU Time' })
    $gpu = @($frames | ForEach-Object { [double]$_.'GPU Time' } | Where-Object { $_ -gt 0 })
    if ($gpu.Count -lt 1000) { throw "No usable GPU timing. Logs: $logs" }
    $report = [ordered]@{
      window = @{ width = $size[0]; height = $size[1]; dpi = $size[2] }
      adapter = Read-Adapter $clientLog
      frames = @{
        cpuMs = Measure-Quantiles $cpu
        gpuMs = Measure-Quantiles $gpu
        csvSha256 = (Get-FileHash -LiteralPath $csv -Algorithm SHA256).Hash.ToLowerInvariant()
      }
    }
    $messages = @(Read-Metrics $clientLog)
    if ($authoritative) {
      $delivery = @($messages | Where-Object { $_.kind -eq 'delivery' })
      if (!$delivery.Count) { throw "No replicated server tick arrived at the client. Logs: $logs" }
      $report.delivery = @{
        observedMs = Measure-Quantiles @($delivery | ForEach-Object { $_.receivedOnHostMs } | ForEach-Object { $_ })
        missedTicks = ($delivery | Measure-Object missed -Sum).Sum
        actors = $delivery[-1].visibleActors
        batches = $delivery
      }
      $serverEvents = @((Read-Metrics $serverLog); (Read-Metrics $serverError))
      $serverStats = @($serverEvents | Where-Object { $_.kind -eq 'sample' -and $_.authoritative } | Sort-Object lastSequence -Unique)
      $serverStart = @($serverEvents | Where-Object { $_.kind -eq 'start' -and $_.authoritative })
      if (!$serverStats.Count -or !$serverStart.Count -or $serverStart[0].actors -ne $report.delivery.actors) {
        throw "Local authoritative timing or the replicated actor count did not match. Logs: $logs"
      }
      $report.serverRoute = $serverStart[0]
      $report.serverStepMs = Measure-Quantiles @($serverStats | ForEach-Object { $_.stepMs / $_.ticks })
      $report.serverSamples = $serverStats
      return $report
    }
    $start = @($messages | Where-Object { $_.kind -eq 'start' })
    $samples = @($messages | Where-Object { $_.kind -eq 'sample' })
    if ($start.Count -ne 1 -or $start[0].backend -ne $name -or $samples.Count -lt 20 -or
        ($samples | Measure-Object -Property crdtBatches -Sum).Sum -eq 0) {
      throw "Incomplete benchmark scene telemetry. Logs: $logs"
    }
    $report.route = $start[0]
    $report.samples = $samples
    foreach ($name in 'moverMs','navcatMs','ecsMs','crdtMs') {
      $report[$name] = Measure-Quantiles @($samples | ForEach-Object { $_.$name / $_.ticks })
    }
    $report.missedTicks = ($samples | Measure-Object missedTicks -Sum).Sum
    $report.routeErrorM = ($samples | Measure-Object maxRouteErrorM -Maximum).Maximum
    return $report
  } finally {
    foreach ($process in @($client, $authority, $previewServer)) {
      if ($process -and !$process.HasExited) { Stop-Process -Id $process.Id }
    }
  }
}

$previousRustLog = $env:RUST_LOG
$previousWgpuBackend = $env:WGPU_BACKEND
$env:RUST_LOG = 'info'
$env:WGPU_BACKEND = 'vulkan'
try {
  $report = [ordered]@{
    clientVersion = $ClientVersion
    clientSha256 = (Get-FileHash -LiteralPath $Bevy -Algorithm SHA256).Hash.ToLowerInvariant()
    labRevision = $sourceRevision
    labSourceSha256 = $aManifest.labInputsSha256
    wasmSha256 = $aManifest.wasmSha256
    source = 'Local instrumented Ground Navigation Lab preview'
    publishedReferenceEntity = $Deployment
    publishedReferenceLookup = $sourceMeta
    parcel = '95,-11'
    fps = $fps
    vsync = $false
    renderer = 'Vulkan'
  }
  if (!$OnlyAuthority) {
    $a = Invoke-WindowRun $LabPreview 'lab' $false
    $b = Invoke-WindowRun $Box3DPreview 'box3d' $false
    foreach ($key in 'route','camera','actors','period','replansPerTick','tickSeconds') {
      if ((ConvertTo-Json -InputObject $a.route.$key -Depth 9 -Compress) -cne (ConvertTo-Json -InputObject $b.route.$key -Depth 9 -Compress)) {
        throw "A/B inputs differ on $key. Logs: $logs"
      }
    }
    foreach ($key in 'width','height','dpi') {
      if ($a.window[$key] -ne $b.window[$key]) { throw "A/B window differs on $key. Logs: $logs" }
    }
    foreach ($key in 'name','driver','backend') {
      if ($a.adapter[$key] -ne $b.adapter[$key]) { throw "A/B GPU adapter differs on $key. Logs: $logs" }
    }
    $report.lab = $a
    $report.box3d = $b
  }
  if ($AuthoritativePreview) { $report.authoritative = Invoke-WindowRun $AuthoritativePreview 'authoritative' $true }
  [System.IO.File]::WriteAllText($Output, ($report | ConvertTo-Json -Depth 15) + "`n", [System.Text.UTF8Encoding]::new($false))
  "Saved windowed Bevy A/B to $Output. Raw frame CSVs and diagnostic logs: $logs"
} finally {
  $env:RUST_LOG = $previousRustLog
  $env:WGPU_BACKEND = $previousWgpuBackend
}
