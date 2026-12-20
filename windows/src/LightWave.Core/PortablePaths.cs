using System.Text.Json;

namespace LightWave.Core;

/// <summary>
/// Resolves every directory LightWave Studio uses, relative to the application folder.
/// No hard-coded absolute paths. If the extracted folder is read-only or inside a protected
/// Windows location, falls back to a per-user data folder and reports why.
/// </summary>
public sealed class PortablePaths
{
    public string AppDir { get; private init; } = "";
    /// <summary>Directory that contains config/, data/, cache/, logs/, projects/, plugins/ (may be AppDir).</summary>
    public string DataRoot { get; private init; } = "";
    public string Assets => Path.Combine(AppDir, "assets");
    public string Native => Path.Combine(AppDir, "native");
    public string Libraries => Path.Combine(AppDir, "libraries");
    public string FfmpegDir => Path.Combine(Libraries, "ffmpeg");
    public string Config { get; private init; } = "";
    public string Data { get; private init; } = "";
    public string Cache { get; private set; } = "";
    public string Logs { get; private init; } = "";
    public string Projects { get; private set; } = "";
    public string Backup { get; private set; } = "";
    public string Plugins { get; private init; } = "";

    public bool UsingFallback { get; private init; }
    public string? FallbackReason { get; private init; }
    public string DatabaseFile => Path.Combine(Data, "lightwave.db");
    public string SettingsFile => Path.Combine(Config, "settings.json");

    public static readonly string[] PortableFolders = { "config", "data", "cache", "logs", "projects", "plugins", "backup" };

    /// <summary>Resolve and create all folders.</summary>
    /// <param name="appDir">Application directory (defaults to AppContext.BaseDirectory).</param>
    /// <param name="dataRootOverride">Explicit data root (tests, --data-root).</param>
    /// <param name="fallbackRoot">Per-user fallback (defaults to %LOCALAPPDATA%\LightWaveStudio).</param>
    public static PortablePaths Resolve(string? appDir = null, string? dataRootOverride = null, string? fallbackRoot = null)
    {
        appDir = Path.GetFullPath(appDir ?? AppContext.BaseDirectory);
        string root;
        bool fallback = false;
        string? reason = null;

        if (!string.IsNullOrWhiteSpace(dataRootOverride))
        {
            root = Path.GetFullPath(dataRootOverride);
        }
        else if (IsProtectedLocation(appDir))
        {
            fallback = true;
            reason = $"The application folder '{appDir}' is a protected Windows location. Your data is stored per-user instead.";
            root = FallbackRoot(fallbackRoot);
        }
        else if (!IsWritable(appDir))
        {
            fallback = true;
            reason = $"The application folder '{appDir}' is read-only. Extract LightWave Studio to a writable folder to use portable mode. Your data is stored per-user instead.";
            root = FallbackRoot(fallbackRoot);
        }
        else
        {
            root = appDir;
        }

        var p = new PortablePaths
        {
            AppDir = appDir,
            DataRoot = root,
            Config = Path.Combine(root, "config"),
            Data = Path.Combine(root, "data"),
            Cache = Path.Combine(root, "cache"),
            Logs = Path.Combine(root, "logs"),
            Projects = Path.Combine(root, "projects"),
            Backup = Path.Combine(root, "backup"),
            Plugins = Path.Combine(root, "plugins"),
            UsingFallback = fallback,
            FallbackReason = reason,
        };

        foreach (var f in new[] { p.Config, p.Data, p.Logs, p.Plugins }) Directory.CreateDirectory(f);
        p.ApplyOverrides();
        foreach (var f in new[] { p.Cache, p.Projects, p.Backup }) Directory.CreateDirectory(f);
        if (!IsWritable(p.Data))
            throw new IOException($"No writable data location available ('{p.Data}'). Choose a writable folder with --data-root <folder>.");
        return p;
    }

    /// <summary>User-chosen locations for cache / projects / backup (config/paths.json). Relative paths are relative to DataRoot.</summary>
    private void ApplyOverrides()
    {
        var file = Path.Combine(Config, "paths.json");
        if (!File.Exists(file)) return;
        try
        {
            var o = JsonSerializer.Deserialize<PathOverrides>(File.ReadAllText(file));
            if (o is null) return;
            string R(string? v, string def) => string.IsNullOrWhiteSpace(v) ? def : Path.GetFullPath(Path.Combine(DataRoot, v));
            Cache = R(o.Cache, Cache);
            Projects = R(o.Projects, Projects);
            Backup = R(o.Backup, Backup);
        }
        catch (Exception ex) when (ex is JsonException or IOException)
        {
            // Ignore a broken overrides file; defaults stay in effect (never block startup, never lose data).
        }
    }

    public void SaveOverrides(string? cache, string? projects, string? backup)
    {
        var o = new PathOverrides { Cache = cache, Projects = projects, Backup = backup };
        AtomicFile.WriteAllText(Path.Combine(Config, "paths.json"), JsonSerializer.Serialize(o, new JsonSerializerOptions { WriteIndented = true }));
    }

    private sealed class PathOverrides
    {
        public string? Cache { get; set; }
        public string? Projects { get; set; }
        public string? Backup { get; set; }
    }

    private static string FallbackRoot(string? custom) =>
        custom ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LightWaveStudio");

    public static bool IsWritable(string dir)
    {
        try
        {
            Directory.CreateDirectory(dir);
            var probe = Path.Combine(dir, $".lw-write-test-{Environment.ProcessId}-{Guid.NewGuid():N}");
            File.WriteAllText(probe, "x");
            File.Delete(probe);
            return true;
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Security.SecurityException)
        {
            return false;
        }
    }

    public static bool IsProtectedLocation(string dir)
    {
        if (!OperatingSystem.IsWindows()) return false;
        var protectedRoots = new[]
        {
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
            Environment.GetFolderPath(Environment.SpecialFolder.Windows),
        };
        foreach (var r in protectedRoots)
        {
            if (string.IsNullOrEmpty(r)) continue;
            var root = Path.GetFullPath(r).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (Path.GetFullPath(dir).StartsWith(root, StringComparison.OrdinalIgnoreCase)) return true;
        }
        return false;
    }
}

/// <summary>Crash-safe file writes: write temp, then replace (keeps a .bak of the previous version).</summary>
public static class AtomicFile
{
    public static void WriteAllText(string path, string content)
    {
        var dir = Path.GetDirectoryName(path)!;
        Directory.CreateDirectory(dir);
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, content);
        if (File.Exists(path)) File.Replace(tmp, path, path + ".bak");
        else File.Move(tmp, path);
    }
}
