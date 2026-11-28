param(
    [Parameter(Mandatory)][string] $Unity,
    [Parameter(Mandatory)][string] $Upstream,
    [Parameter(Mandatory)][string] $Fixture,
    [Parameter(Mandatory)][string] $Result,
    [string] $ProbeSource = (Join-Path $PSScriptRoot 'WidthProbe.cs'),
    [string] $EntryMethod = 'GroundNavigation.WidthProbe.Run'
)

$ErrorActionPreference = 'Stop'
$revision = '0987a11c1edd519129f6e048bdb98d72d1aeed35'
if ((git -C $Upstream rev-parse HEAD) -ne $revision) {
    throw "Expected pinned DotsNav source at $revision."
}
$root = Join-Path ([IO.Path]::GetTempPath()) ('dcl-lct-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$assets = New-Item -ItemType Directory -Path (Join-Path $root 'Assets')
$packages = New-Item -ItemType Directory -Path (Join-Path $root 'Packages')
$settings = New-Item -ItemType Directory -Path (Join-Path $root 'ProjectSettings')
Set-Content (Join-Path $settings 'ProjectVersion.txt') 'm_EditorVersion: 6000.3.9f1'
Set-Content (Join-Path $packages 'manifest.json') '{"dependencies":{"com.unity.entities":"1.4.2","com.unity.collections":"2.6.2"}}'
Set-Content (Join-Path $assets 'DotsNav.WidthProbe.asmdef') '{"name":"DotsNav.WidthProbe","references":["Unity.Burst","Unity.Collections","Unity.Entities","Unity.Mathematics"],"allowUnsafeCode":true}'

# Compile only the algorithm and its dependencies. Read each file from the pinned Git tree.
$sources = git -C $Upstream ls-tree -r --name-only HEAD -- Assets/DotsNav
$sources = $sources | Where-Object {
    $_ -match '/Core/((Angle|Assert|IntPtr|Math|Mem)\.cs|Collections/.*\.cs|Predicates/.*\.cs|Extensions/.*\.cs|Drawing/(LineBuffer|Public|Unmanaged|Unit)\.cs)$' -or
    $_ -match '/Navmesh/((?!FriendAssembly)\w+\.cs|Navmesh/.*\.cs|Data/NavmeshComponent\.cs)$' -or
    $_ -match '/PathFinding/((?!FriendAssembly)\w+\.cs|Data/(PathSegmentElement|TriangleElement)\.cs)$'
}
foreach ($source in $sources) {
    $lines = git -C $Upstream show "HEAD:$source"
    if ($LASTEXITCODE -ne 0) { throw "Could not read $source." }
    $contents = $lines -join "`n"
    if ($source -like '*/Core/Collections/List.cs') {
        # Unity Collections 2.6 uses a generic UnsafeList with the same native storage semantics.
        $contents = $contents.Replace('where T : struct', 'where T : unmanaged')
        $contents = $contents.Replace('UnsafeList* _list;', 'UnsafeList<T>* _list;')
        $contents = $contents.Replace('UnsafeList.Create(UnsafeUtility.SizeOf<T>(), UnsafeUtility.AlignOf<T>(), initialCapacity, allocator)', 'UnsafeList<T>.Create(initialCapacity, allocator)')
        $contents = $contents.Replace('RemoveAt<T>(', 'RemoveAt(').Replace('Resize<T>(', 'Resize(')
        $contents = $contents.Replace('_list->Sort<T>();', 'NativeSortExtension.Sort((T*) _list->Ptr, Length);')
        $contents = $contents.Replace('AddRange<T>(r.GetUnsafeReadOnlyPtr()', 'AddRange((T*)r.GetUnsafeReadOnlyPtr()')
        $contents = $contents.Replace('RemoveAtSwapBack<T>(', 'RemoveAtSwapBack(')
    }
    if ($source -match '/(HashSet|Stack|ListExtensions)\.cs$') {
        $contents = $contents.Replace('where T : struct', 'where T : unmanaged')
    }
    Set-Content -Encoding utf8NoBOM (Join-Path $assets (Split-Path -Leaf $source)) $contents
}
Copy-Item -LiteralPath $ProbeSource -Destination $assets
$log = Join-Path $root 'unity.log'
$rawResult = Join-Path $root 'result.json'
Write-Host "Unity probe log $log"
$process = Start-Process -FilePath $Unity -ArgumentList @(
    '-batchmode', '-nographics', '-quit', '-projectPath', ('"' + $root + '"'),
    '-logFile', ('"' + $log + '"'), '-executeMethod', $EntryMethod,
    '-widthInput', ('"' + $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Fixture) + '"'),
    '-widthOutput', ('"' + $rawResult + '"')
) -WindowStyle Hidden -Wait -PassThru
if ($process.ExitCode -ne 0) {
    Select-String -LiteralPath $log -Pattern 'error CS|Exception:|Aborting|Failed to' | Select-Object -Last 24
    throw "Unity exited with status $($process.ExitCode)."
}
if (!(Test-Path -LiteralPath $rawResult -PathType Leaf)) { throw "No DotsNav output was produced." }
Copy-Item -LiteralPath $rawResult -Destination $Result
