LightWave Studio — Windows Portable Edition
===========================================

HOW TO RUN
  1. Extract LightWaveStudio-Windows-x64.zip anywhere (Desktop, Documents, a USB stick…).
  2. Open the extracted "LightWaveStudio" folder.
  3. Double-click LightWaveStudio.exe.

No installer. No administrator rights. No .NET or Visual Studio needed — everything is included.
Works fully offline (only Weather and News need internet).

WHERE YOUR DATA LIVES (portable mode)
  config/     settings
  data/       local database (profiles, activity)
  projects/   your projects  — back these up!
  cache/      temporary files (safe to delete)
  logs/       diagnostic logs
  plugins/    optional plugins (see plugins/README in the docs)
  backup/     automatic backups

To move LightWave Studio to another PC, copy the whole folder.
To uninstall, delete the folder.

IF THE FOLDER IS READ-ONLY (e.g. Program Files or a locked drive)
  LightWave Studio tells you, and stores data in %LOCALAPPDATA%\LightWaveStudio instead.
  You can also choose a folder yourself:  LightWaveStudio.exe --data-root "D:\MyLightWaveData"

TROUBLESHOOTING
  * Windows SmartScreen: choose "More info" → "Run anyway" (the app is not code-signed yet).
  * Run diagnostics:  LightWaveStudio.exe --self-test --report check.json
  * Logs are in the logs/ folder.

Third-party components: .NET (MIT), SQLite (public domain), FFmpeg LGPL build in libraries/ffmpeg
(see libraries/ffmpeg/LICENSE*), SkiaSharp / OpenCV in later phases (see THIRD-PARTY-NOTICES).
