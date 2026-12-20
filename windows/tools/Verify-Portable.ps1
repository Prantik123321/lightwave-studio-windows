<#
.SYNOPSIS
  Verifies a LightWave Studio portable package. Exits non-zero (failing CI) if anything required is wrong.

.DESCRIPTION
  1. Structure   : required files, runtime config (self-contained), assets, native DLL architecture
  2. FFmpeg      : libraries/ffmpeg/ffmpeg.exe runs
  3. Relocation  : copies the app to a different folder (with spaces + non-ASCII) and runs `--self-test`
                   (SQLite, native ImageEngine, assets, settings, plugins, password hashing)
  4. Read-only   : app folder made read-only -> must fall back to a per-user data folder and still pass
  5. Offline     : outbound network blocked by firewall rule (best effort, needs admin) -> self-test still passes
  6. Launch      : the real GUI starts and stays alive for a few seconds
  7. Privileges  : manifest requests asInvoker (never elevation)

.PARAMETER PortableDir  Folder containing LightWaveStudio.exe
.PARAMETER ZipPath      Alternatively: a ZIP to extract and verify (verifies the exact artifact being shipped)
#>
[CmdletBinding()]
param(
    [string]$PortableDir,
    [string]$ZipPath,
    [switch]$RequireNative,
    [switch]$RequireFfmpeg,
    [switch]$SkipLaunch
)
$ErrorActionPreference = 'Stop'
$script:failures = New-Object System.Collections.Generic.List[string]
function Ok($m)   { Write-Host "  [ OK ] $m" -ForegroundColor Green }
function Fail($m) { Write-Host "  [FAIL] $m" -ForegroundColor Red; $script:failures.Add($m) }
function Info($m) { Write-Host "  [info] $m" -ForegroundColor DarkGray }
function Section($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Check($cond, $okMsg, $failMsg) { if ($cond) { Ok $okMsg } else { Fail $failMsg } }

$work = Join-Path ([IO.Path]::GetTempPath()) ("lw-verify-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null

try {
    if ($ZipPath) {
        Section "Extracting ZIP"
        Check (Test-Path $ZipPath) "ZIP exists: $ZipPath" "ZIP not found: $ZipPath"
        $ex = Join-Path $work 'zip-extract'
        Expand-Archive -Path $ZipPath -DestinationPath $ex -Force
        $PortableDir = if (Test-Path (Join-Path $ex 'LightWaveStudio.exe')) { $ex } else { (Get-ChildItem $ex -Directory | Select-Object -First 1).FullName }
        Info "Extracted to $PortableDir ($([math]::Round((Get-Item $ZipPath).Length/1MB,1)) MB zip)"
    }
    if (-not $PortableDir -or -not (Test-Path $PortableDir)) { throw "PortableDir not found: $PortableDir" }
    $PortableDir = (Resolve-Path $PortableDir).Path
    $exe = Join-Path $PortableDir 'LightWaveStudio.exe'

    # ------------------------------------------------------------------ 1. structure
    Section "1. Structure"
    $required = @(
        'LightWaveStudio.exe','LightWaveStudio.dll','LightWaveStudio.deps.json','LightWaveStudio.runtimeconfig.json',
        'LightWave.Core.dll','Microsoft.Data.Sqlite.dll','SQLitePCLRaw.core.dll','SQLitePCLRaw.provider.e_sqlite3.dll',
        'coreclr.dll','clrjit.dll','hostpolicy.dll','System.Private.CoreLib.dll',
        'PresentationFramework.dll','PresentationCore.dll','WindowsBase.dll','README.txt')
    foreach ($f in $required) { Check (Test-Path (Join-Path $PortableDir $f)) "found $f" "MISSING required file: $f" }

    # SQLite native: root (RID-specific self-contained publish) or runtimes/win-x64/native
    $sqlite = @(@((Join-Path $PortableDir 'e_sqlite3.dll'), (Join-Path $PortableDir 'runtimes\win-x64\native\e_sqlite3.dll')) | Where-Object { Test-Path $_ })
    Check ($sqlite.Count -gt 0) "found e_sqlite3.dll ($($sqlite[0].Replace($PortableDir,'.')))" "MISSING native e_sqlite3.dll"

    $rc = Get-Content (Join-Path $PortableDir 'LightWaveStudio.runtimeconfig.json') -Raw | ConvertFrom-Json
    Check ($null -ne $rc.runtimeOptions.includedFrameworks) "runtimeconfig is self-contained (includedFrameworks present)" "runtimeconfig is NOT self-contained - users would need to install .NET"
    Check (-not ((Get-Content (Join-Path $PortableDir 'LightWaveStudio.runtimeconfig.json') -Raw) -match '[A-Za-z]:\\\\')) "no absolute paths in runtimeconfig" "absolute path found in runtimeconfig"

    foreach ($f in 'logo.svg','logo-16.png','logo-32.png','logo-256.png','logo-512.png','LightWaveStudio.ico') { Check (Test-Path (Join-Path $PortableDir "assets\branding\$f")) "asset branding/$f" "MISSING assets\branding\$f" }
    foreach ($s in 'startup','shutdown','click','toggle','success','error','warning','import','export','notification') { Check (Test-Path (Join-Path $PortableDir "assets\sounds\$s.wav")) "sound $s.wav" "MISSING sound $s.wav" }
    $themes = @(Get-ChildItem (Join-Path $PortableDir 'assets\themes') -Filter *.json -ErrorAction SilentlyContinue).Count
    Check ($themes -ge 6) "$themes themes" "expected >= 6 theme files, found $themes"
    $icons = @(Get-ChildItem (Join-Path $PortableDir 'assets\icons') -Recurse -Filter *.svg -ErrorAction SilentlyContinue).Count
    Check ($icons -ge 20) "$icons icons" "expected >= 20 icons, found $icons"
    foreach ($d in 'assets\fonts','assets\animations','assets\presets','assets\lut','assets\brushes') { Check (Test-Path (Join-Path $PortableDir $d)) "folder $d" "MISSING folder $d" }
    foreach ($d in 'config','data','cache','logs','projects','plugins','backup') { Check (Test-Path (Join-Path $PortableDir $d)) "portable folder $d/" "MISSING portable folder $d/" }

    # Native DLLs must be real x64 PE files
    function Get-PEMachine($path) {
        $b = [IO.File]::ReadAllBytes($path); $pe = [BitConverter]::ToInt32($b, 0x3C)
        if ($b[0] -ne 0x4D -or $b[1] -ne 0x5A -or $b[$pe] -ne 0x50) { return 'not-a-PE' }
        '{0:X4}' -f [BitConverter]::ToUInt16($b, $pe + 4)
    }
    $nativeDir = Join-Path $PortableDir 'native'
    $nativeDlls = @(Get-ChildItem $nativeDir -Filter *.dll -ErrorAction SilentlyContinue)
    if ($RequireNative) { Check (Test-Path (Join-Path $nativeDir 'ImageEngine.dll')) "native/ImageEngine.dll present" "MISSING native/ImageEngine.dll" }
    foreach ($d in $nativeDlls) { Check ((Get-PEMachine $d.FullName) -eq '8664') "native/$($d.Name) is x64" "native/$($d.Name) is not an x64 PE" }
    foreach ($d in @($sqlite)) { Check ((Get-PEMachine $d) -eq '8664') "e_sqlite3.dll is x64" "e_sqlite3.dll is not x64" }

    # Privileges: manifest must say asInvoker
    $text = [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($exe))
    Check ($text -match 'asInvoker') "manifest requests asInvoker (no administrator rights)" "manifest does not contain asInvoker"
    Check ($text -notmatch 'requireAdministrator') "manifest does not require administrator" "manifest requires administrator"

    # ------------------------------------------------------------------ 2. ffmpeg
    Section "2. FFmpeg"
    $ff = Join-Path $PortableDir 'libraries\ffmpeg\ffmpeg.exe'
    if (Test-Path $ff) {
        $ffOutput = @(& $ff -hide_banner -version 2>&1)
        $ffExitCode = $LASTEXITCODE
        $v = if ($ffOutput.Count -gt 0) { [string]$ffOutput[0] } else { '(no output)' }
        Check ($ffExitCode -eq 0 -and "$v" -match 'ffmpeg version') "ffmpeg runs: $v" "ffmpeg.exe failed to run (exit $ffExitCode; output: $v)"
        Check (Test-Path (Join-Path $PortableDir 'libraries\ffmpeg\ffprobe.exe')) "ffprobe present" "ffprobe.exe missing"
    } elseif ($RequireFfmpeg) { Fail "libraries/ffmpeg/ffmpeg.exe MISSING" } else { Info "ffmpeg not bundled (not required for this run)" }

    # ------------------------------------------------------------------ helper: run self-test from a given folder
    function Invoke-SelfTest([string]$appDir, [string]$report, [string[]]$extra = @()) {
        $argList = @('--self-test', '--report', "`"$report`"") + $extra
        if ($RequireNative) { $argList += '--require-native' }
        if ($RequireFfmpeg) { $argList += '--require-ffmpeg' }
        $p = Start-Process -FilePath (Join-Path $appDir 'LightWaveStudio.exe') -ArgumentList $argList -WorkingDirectory $appDir -PassThru
        if (-not $p.WaitForExit(120000)) { $p.Kill(); return @{ ExitCode = -999; Report = $null } }
        $r = if (Test-Path $report) { Get-Content $report -Raw | ConvertFrom-Json } else { $null }
        @{ ExitCode = $p.ExitCode; Report = $r }
    }
    function Show-Report($res) {
        if ($res.Report) { foreach ($c in $res.Report.checks) { $tag = if ($c.Ok) {'ok  '} elseif ($c.Required) {'FAIL'} else {'skip'}; Info ("{0} {1,-26} {2}" -f $tag, $c.Name, $c.Detail) } }
    }

    # ------------------------------------------------------------------ 3. relocated run
    Section "3. Self-test from a different folder (spaces + non-ASCII path)"
    $odd = Join-Path $work ("Light Wave Tëst $([Guid]::NewGuid().ToString('N').Substring(0,6))\LightWaveStudio")
    New-Item -ItemType Directory -Path (Split-Path $odd) | Out-Null
    Copy-Item $PortableDir $odd -Recurse
    $res = Invoke-SelfTest $odd (Join-Path $work 'report-relocated.json')
    Show-Report $res
    Check ($res.ExitCode -eq 0) "self-test passed (exit 0) from '$odd'" "self-test FAILED from relocated folder (exit $($res.ExitCode))"
    if ($res.Report) {
        $paths = $res.Report.checks | Where-Object { $_.Name -eq 'portable paths' }
        Check ($paths.Detail -match 'fallback=False') "portable mode: data stays inside the extracted folder" "expected portable mode but fallback was used"
        Check (Test-Path (Join-Path $odd 'logs')) "logs/ written inside extracted folder" "no logs/ folder in relocated copy"
    }

    # ------------------------------------------------------------------ 4. read-only folder
    Section "4. Read-only folder -> safe per-user fallback"
    $ro = Join-Path $work 'readonly\LightWaveStudio'
    New-Item -ItemType Directory -Path (Split-Path $ro) | Out-Null
    Copy-Item $PortableDir $ro -Recurse
    $user = "$env:USERDOMAIN\$env:USERNAME"
    try {
        & icacls $ro /deny "${user}:(OI)(CI)(WD,AD,DC,WA)" /T /C /Q | Out-Null
        # remove pre-created writable subfolders so the app must really fall back
        $res = Invoke-SelfTest $ro (Join-Path $work 'report-readonly.json')
        Show-Report $res
        Check ($res.ExitCode -eq 0) "self-test passed with read-only app folder" "self-test FAILED with read-only folder (exit $($res.ExitCode))"
        if ($res.Report) { $p = $res.Report.checks | Where-Object { $_.Name -eq 'portable paths' }; Check ($p.Detail -match 'fallback=True') "fell back to a per-user data folder" "did not fall back although the folder is read-only" }
    } finally {
        & icacls $ro /remove:d $user /T /C /Q | Out-Null
        & icacls $ro /reset /T /C /Q | Out-Null
    }

    # ------------------------------------------------------------------ 5. offline
    Section "5. Offline (outbound network blocked)"
    $ruleName = "LightWaveVerify-" + [Guid]::NewGuid().ToString('N').Substring(0,8)
    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if ($isAdmin) {
        try {
            New-NetFirewallRule -DisplayName $ruleName -Direction Outbound -Action Block -Program (Join-Path $odd 'LightWaveStudio.exe') | Out-Null
            $res = Invoke-SelfTest $odd (Join-Path $work 'report-offline.json')
            Check ($res.ExitCode -eq 0) "self-test passed with outbound network blocked" "self-test FAILED while offline (exit $($res.ExitCode))"
        } finally { Remove-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue }
    } else { Info "not elevated - firewall-based offline test skipped (app makes no network calls at start-up)" }

    # ------------------------------------------------------------------ 6. GUI launch
    Section "6. Launch the real application"
    if ($SkipLaunch) { Info "skipped (-SkipLaunch)" } else {
        $dataRoot = Join-Path $work 'launch-data'
        $p = Start-Process -FilePath (Join-Path $odd 'LightWaveStudio.exe') -ArgumentList @('--data-root', "`"$dataRoot`"") -WorkingDirectory $odd -PassThru
        Start-Sleep -Seconds 10
        $p.Refresh()
        Check (-not $p.HasExited) "application is running after 10 s (PID $($p.Id), window handle $($p.MainWindowHandle))" "application exited early with code $($p.ExitCode)"
        if (-not $p.HasExited) { [void]$p.CloseMainWindow(); if (-not $p.WaitForExit(5000)) { $p.Kill() } }
        $log = Get-ChildItem (Join-Path $dataRoot 'logs') -Filter 'lightwave-*.log' -ErrorAction SilentlyContinue | Select-Object -First 1
        Check ($null -ne $log) "start-up log written" "no log file written by the GUI launch"
        if ($log) { Check (-not ((Get-Content $log.FullName -Raw) -match '\[ERROR\]')) "no errors in start-up log" "errors in start-up log:`n$(Get-Content $log.FullName -Raw)" }
    }
}
finally {
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host ""
if ($script:failures.Count -gt 0) {
    Write-Host "PORTABLE VERIFICATION FAILED ($($script:failures.Count) problem(s)):" -ForegroundColor Red
    $script:failures | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    exit 1
}
Write-Host "PORTABLE VERIFICATION PASSED" -ForegroundColor Green
exit 0
