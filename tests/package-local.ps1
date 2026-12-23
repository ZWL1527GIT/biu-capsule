param([string]$BuildId = (Get-Date -Format 'yyyyMMdd-HHmmss'), [string]$FfmpegDirectory)
$ErrorActionPreference='Stop'
if($BuildId -notmatch '^[a-zA-Z0-9-]+$'){throw 'Invalid build ID'}
$src=Split-Path $PSScriptRoot -Parent
$parent=Split-Path $src -Parent
$old=Join-Path $parent 'biu-melos-controls-test'
$out=Join-Path $parent ('biu-melos-'+$BuildId)
if(Test-Path -LiteralPath $out){throw 'Output exists; use a new build ID'}
$build=Join-Path $out 'build-stage'; $app=Join-Path $out 'app-stage';$bin=Join-Path $out 'Biu-Test'
New-Item -ItemType Directory -Path $build,$app,$bin | Out-Null
foreach($n in @('src','electron','shared','plugins','package.json','tsconfig.json','postcss.config.mjs','.browserslistrc')){Copy-Item -LiteralPath (Join-Path $src $n) -Destination $build -Recurse}
Copy-Item -LiteralPath (Join-Path $old 'build-stage\rsbuild.config.ts') -Destination $build
New-Item -ItemType Junction -Path (Join-Path $build 'node_modules') -Target (Join-Path $src 'node_modules') | Out-Null
Push-Location $build
try { & (Join-Path $src 'node_modules\.bin\rsbuild.cmd') build; if($LASTEXITCODE){throw 'Build failed'} } finally {Pop-Location}
foreach($n in @('node_modules','package.json','LICENSE')){Copy-Item -LiteralPath (Join-Path $old ('app-stage\'+$n)) -Destination $app -Recurse}
foreach($n in @('.electron','dist')){Copy-Item -LiteralPath (Join-Path $build $n) -Destination $app -Recurse}
foreach($n in @('test-entry.mjs','smoke-test.mjs')){Copy-Item -LiteralPath (Join-Path $old ('app-stage\.electron\'+$n)) -Destination (Join-Path $app '.electron')}
$html=Join-Path $app 'dist\web\index.html'
$badge='<script>if(!location.hash || location.hash==="#/" || location.hash==="#")document.write(`<div style="position:fixed;bottom:0;left:0;z-index:2147483647;font:10px sans-serif;background:#111;color:#aaa;pointer-events:none">Biu Test '+$BuildId+'</div>`);</script>'
[IO.File]::WriteAllText($html,([IO.File]::ReadAllText($html).Replace('</body>',$badge+'</body>')))
$entryPath=Join-Path $app '.electron\test-entry.mjs'
$entry=[IO.File]::ReadAllText($entryPath)
$entry=$entry.Replace('app, BrowserWindow, session', 'app, BrowserWindow, session, Tray')
$entry=$entry.Replace('if (smoke) {', 'if (smoke) {'+"`n"+'  if (!globalThis.__biuTrayHook) { globalThis.__biuTrayHook = true; const set = Tray.prototype.setContextMenu; Tray.prototype.setContextMenu = function(menu) { globalThis.__biuTrayMenu = menu; return set.call(this,menu); }; }')
$entry=$entry.Replace('  app.commandLine.appendSwitch("disable-background-networking");', '  BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive = BrowserWindow.prototype.focus = function () {};'+"`n"+'  app.commandLine.appendSwitch("disable-background-networking");')
$entry=$entry.Replace('(_, callback) => callback({ cancel: true })', '({url}, callback) => callback({ cancel: !url.startsWith("https://api.bilibili.com/") })')
$fixture=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'offline-search-fixture.txt'))
$entry=$entry.Replace('    session.defaultSession.webRequest.onBeforeRequest', $fixture+"`n"+'    session.defaultSession.webRequest.onBeforeRequest')
[IO.File]::WriteAllText($entryPath,$entry)
$smokePath=Join-Path $app '.electron\smoke-test.mjs'
$smoke=[IO.File]::ReadAllText($smokePath)
$extra=@"
    await execute(card, () => {
      const select=document.querySelector('.lyric-material select');
      if (!select) throw new Error('Material selector missing');
      for(const value of ['light','water','aurora']) {
        select.value=value; select.dispatchEvent(new Event('change',{bubbles:true}));
      }
    });
    await until(() => execute(card, () => document.querySelector('.lyric-material')?.dataset.material==='aurora'), 'material changed');
    steps.push('Three lyric material options reachable and change applied');
"@
$anchor='    steps.push("Native renderer imports UTF-8 test LRC, highlights timed words, falls back to plain row");'
$smoke=$smoke.Replace($anchor, $extra+"`n"+$anchor)
$smoke=$smoke.Replace('words.compareDocumentPosition(title)', 'title.compareDocumentPosition(words)')
$smoke=$smoke.Replace('    const pick = (hash)', "    const capsuleOpenStarted=Date.now();`n    const pick = (hash)")
$opening=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'capsule-opening-smoke.txt'))
$smoke=$smoke.Replace('    phase = "test pin control";', $opening+"`n"+'    phase = "test pin control";')
$threeRow=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'capsule-three-row-smoke.txt'))
$smoke=$smoke.Replace('    phase = "close windows";', $threeRow+"`n"+'    phase = "close windows";')
$smoke=$smoke.Replace('    const capsuleAgain = await pick("taskbar-capsule");', '    const capsuleAgain = await pick("taskbar-capsule");'+"`n"+'    if (globalThis.__checkFreeCapsuleAnchor) { await until(()=>globalThis.__checkFreeCapsuleAnchor(capsuleAgain), "free placement restored on reopening"); steps.push("Native free position restored after closing and reopening from the main toolbar"); }')
$cardMenu=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'capsule-card-menu-smoke.txt'))
$smoke=[regex]::Replace($smoke,'(?s)    await until\(\(\) => click\(capsuleAgain,.*?    steps\.push\("Capsule lyric button opens the desktop card through native IPC"\);',[System.Text.RegularExpressions.MatchEvaluator]{ param($m) $cardMenu })
[IO.File]::WriteAllText($smokePath,$smoke)
Get-ChildItem -LiteralPath (Join-Path $old 'Biu-Desktop-Test') | Where-Object {$_.Name -notmatch 'Profile|^resources$'} | ForEach-Object {Copy-Item -LiteralPath $_.FullName -Destination $bin -Recurse}
New-Item -ItemType Directory -Path (Join-Path $bin 'resources') | Out-Null
# Like the installer, keep running executables outside app.asar.
$ffmpegSource = Join-Path $src 'electron\ffmpeg\ffmpeg.exe'
if ($FfmpegDirectory) {
  $FfmpegDirectory = (Resolve-Path -LiteralPath $FfmpegDirectory).Path
  $ffmpegSource = Join-Path $FfmpegDirectory 'bin\ffmpeg.exe'
  $encoders = & $ffmpegSource -hide_banner -encoders 2>&1 | Out-String
  if ($LASTEXITCODE -or $encoders -notmatch '\blibmp3lame\b') { throw 'Selected FFmpeg must support libmp3lame' }
}
if (!(Test-Path -LiteralPath $ffmpegSource -PathType Leaf)) { throw 'Bundled Windows FFmpeg executable is missing' }
$ffmpegResources = Join-Path $bin 'resources\electron\ffmpeg'
New-Item -ItemType Directory -Path $ffmpegResources | Out-Null
Copy-Item -LiteralPath $ffmpegSource -Destination (Join-Path $ffmpegResources 'ffmpeg.exe')
if ($FfmpegDirectory) {
  foreach ($notice in @('LICENSE','README.txt','doc')) { Copy-Item -LiteralPath (Join-Path $FfmpegDirectory $notice) -Destination $ffmpegResources -Recurse }
  @('Local private test build; not a public release.','FFmpeg source: https://github.com/GyanD/codexffmpeg/releases/tag/9.1','Source commit: 74e4393595',('FFmpeg SHA256: '+(Get-FileHash -LiteralPath $ffmpegSource).Hash)) | Set-Content -LiteralPath (Join-Path $ffmpegResources 'BIU-FFmpeg-Provenance.txt')
}
& (Join-Path $parent 'node_modules\.bin\asar.cmd') pack $app (Join-Path $bin 'resources\app.asar')
if($LASTEXITCODE){throw 'ASAR failed'}
Get-FileHash -LiteralPath (Join-Path $bin 'resources\app.asar') | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'payload.json')
Write-Output $bin
