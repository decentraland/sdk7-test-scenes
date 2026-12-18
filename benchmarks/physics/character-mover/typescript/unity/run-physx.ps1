param([Parameter(Mandatory)][string]$UnityEditor)

$ErrorActionPreference = 'Stop'
$editor = (Resolve-Path -LiteralPath $UnityEditor).Path
$fixtureFile = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../../../../scenes/95,-11-ground-navigation/src/character-mover/examples/round-fixtures.json')).Path
$count = (Get-Content -LiteralPath $fixtureFile -Raw | ConvertFrom-Json).cases.Count
$project = Join-Path ([System.IO.Path]::GetTempPath()) ('box3d-physx-' + [guid]::NewGuid())
$assets = Join-Path $project 'Assets/Editor'
$packages = Join-Path $project 'Packages'
$null = New-Item -ItemType Directory -Path $assets, $packages -Force
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'RoundFixtureRunner.cs') -Destination $assets
Set-Content -LiteralPath (Join-Path $packages 'manifest.json') -Value '{"dependencies":{"com.unity.modules.physics":"1.0.0","com.unity.modules.jsonserialize":"1.0.0"}}'
$log = Join-Path $project 'physx.log'
$previous = $env:BOX3D_ROUND_FIXTURES
$env:BOX3D_ROUND_FIXTURES = $fixtureFile
try {
    $editorArgs = "-batchmode -nographics -quit -projectPath `"$project`" -executeMethod RoundFixtureRunner.Run -logFile `"$log`""
    $process = Start-Process -FilePath $editor -ArgumentList $editorArgs -WindowStyle Hidden -PassThru -Wait
} finally {
    $env:BOX3D_ROUND_FIXTURES = $previous
}
$results = @(Select-String -LiteralPath $log -Pattern '^\[box3d-round-physx\] ' | ForEach-Object Line)
$results
if ($process.ExitCode -ne 0 -or @($results | Where-Object { $_ -match ' pass ' }).Count -ne $count) {
    throw "PhysX comparison exited $($process.ExitCode). Log: $log"
}
