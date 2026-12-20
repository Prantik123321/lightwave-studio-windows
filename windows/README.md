# LightWave Studio — Windows Portable Edition

**Download ZIP → extract → open `LightWaveStudio.exe`.** No installer, no administrator rights, no .NET SDK to install. The desktop shell uses the Microsoft Edge WebView2 Runtime (normally already present on Windows 11).

> **Status: Phase 1 (portable foundation).** Read [Honest status](#honest-status) before relying on anything here.

## Honest status

| Area | State |
|---|---|
| `LightWave.Core` (paths, settings, SQLite, hashing, logging, native loader, FFmpeg locator, plugin host, self-test) | ✅ compiles; 20 xUnit tests pass (run on Linux during development) |
| `LightWave.App` (WPF host embedding the bundled React workspace through WebView2, self-test mode) | ✅ compiles incl. XAML; ✅ publishes self-contained `win-x64` (252 files, ≈136 MB unpacked, R2R off in dev check) · ❌ **never launched** – visuals unverified |
| `native/ImageEngine` (C++) | ✅ compiles with g++ and gives correct results · ❌ not yet built with MSVC |
| `tools/Verify-Portable.ps1` | ✅ parses; structure checks exercised against a real publish · ❌ launch/read-only/offline stages never run on Windows |
| `.github/workflows/windows-portable.yml` | ❌ never executed |
| Photo / Video / Painting studios, 20 modules, SkiaSharp, OpenCV, ONNX | ⏳ the bundled React workspace provides the current UI/tools; native WPF/C++ processing integrations remain in later phases. |
| Code signing | ⏳ not signed → Windows SmartScreen will warn |

Nothing is stubbed to look finished: `VideoEngine.dll` / `GraphicsEngine.dll` don't exist yet, so the verifier doesn't require them.

## Layout of the portable folder (actual `dotnet publish` output, adapted from the reference structure)

```
LightWaveStudio/
├─ LightWaveStudio.exe  .dll  .deps.json  .runtimeconfig.json   (self-contained: includedFrameworks)
├─ *.dll                      .NET runtime + WPF + e_sqlite3.dll
│                             (RID-specific self-contained publish flattens runtimes/win-x64/native/* into the root;
│                              the verifier accepts either location)
├─ native/ImageEngine.dll     C++ engine (static MSVC runtime → no vcruntime dependency)
├─ libraries/ffmpeg/          ffmpeg.exe, ffprobe.exe (LGPL build, fetched in CI) + license
├─ assets/                    branding, icons, sounds, fonts, animations, themes, presets, lut, brushes
├─ plugins/ data/ cache/ logs/ projects/ config/ backup/
└─ README.txt
```

**Single-file publish was evaluated and rejected**: it would extract native DLLs to a temp directory at start-up, which conflicts with “everything stays in the extracted folder” and slows cold start. A multi-file folder with ReadyToRun is used instead. Expect ≈ 130–150 MB unpacked (+ FFmpeg ≈ 100 MB); the 200–500 MB target will be approached as SkiaSharp/OpenCV/ONNX modules arrive.

## WebView2 runtime\n\nThe portable ZIP includes the app's web workspace, but not the Microsoft Edge WebView2 Runtime itself. Windows 11 devices usually already have it. If it is missing, install the official WebView2 Runtime once; the app will show a clear startup error and will not delete local data.\n\n## Portable data model

* Everything is resolved from `AppContext.BaseDirectory` — no absolute paths.
* App folder writable → data lives beside the exe (portable mode).
* App folder read-only **or** under Program Files/Windows → the app says so and uses `%LOCALAPPDATA%\LightWaveStudio`.
* `--data-root "<folder>"` forces a location. `config/paths.json` can relocate `cache`, `projects`, `backup`.
* Settings and `paths.json` are written atomically (temp file + replace, `.bak` kept). A corrupt settings file is **renamed, never overwritten**.
* If no writable location exists the app shows a clear error and exits — it never silently discards data.

## Build

Requirements: .NET 10 SDK, CMake + MSVC (for the native DLL), Windows.

```powershell
cmake -S native -B native/build -A x64 ; cmake --build native/build --config Release   # -> native/bin/ImageEngine.dll
dotnet test tests/LightWave.Tests
dotnet publish src/LightWave.App/LightWave.App.csproj -c Release -r win-x64 --self-contained true -o ../publish/LightWaveStudio
```

The GitHub workflow additionally bundles FFmpeg, creates the empty portable folders, zips, and runs the verifier **on the extracted ZIP** before uploading.

`python tools/generate_assets.py` regenerates logo (SVG/PNG/ICO), 28 icons, 10 WAV cues, themes and an identity LUT — all original, standard library only.

## Verification gates (`tools/Verify-Portable.ps1`)

1. required files/folders, self-contained runtime config, x64 PE check of native DLLs, `asInvoker` manifest
2. `ffmpeg -version` from `libraries/ffmpeg`
3. copy to a path with spaces + non-ASCII, run `LightWaveStudio.exe --self-test` (SQLite, native engine, assets, settings, plugin host, hashing)
4. read-only app folder → must fall back to per-user data and still pass
5. outbound network blocked by firewall rule (needs admin; skipped otherwise)
6. launch the real GUI, must stay alive and log no errors

Note: GitHub runners are administrators, so “works without admin” is covered by the manifest (`asInvoker`), the read-only-folder test and the fact that the app never writes outside its folder / `%LOCALAPPDATA%`.

## Self-test CLI

```
LightWaveStudio.exe --self-test [--require-native] [--require-ffmpeg] [--data-root <dir>] [--report <file.json>]
```
Exit code `0` = all required checks passed, `1` = a check failed, `2` = crashed.

## Plugins

`plugins/<name>/plugin.json` → `{ "entry": "MyPlugin.dll" }`; the DLL references `LightWave.Core` and implements `ILightWavePlugin`. Each plugin loads in its own collectible `AssemblyLoadContext`; load failures are logged and shown in diagnostics but never crash the host.

## Next phases

2 WPF shell + themes port · 4 Photo Studio (port web `imageEngine.ts` pipeline to C++) · 5 FFmpeg video pipeline · 6 SkiaSharp painting · 7 remaining modules · 8 online services (Node) · 9 perf pass · 10 signing + release.
