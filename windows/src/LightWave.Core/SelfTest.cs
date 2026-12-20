using System.Text.Json;

namespace LightWave.Core;

public sealed record CheckResult(string Name, bool Ok, string Detail, bool Required = true);

public sealed class SelfTestOptions
{
    public bool RequireNative { get; set; }
    public bool RequireFfmpeg { get; set; }
    public string? DataRoot { get; set; }
    public string? ReportFile { get; set; }

    public static SelfTestOptions Parse(string[] args)
    {
        var o = new SelfTestOptions();
        for (int i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--require-native": o.RequireNative = true; break;
                case "--require-ffmpeg": o.RequireFfmpeg = true; break;
                case "--data-root" when i + 1 < args.Length: o.DataRoot = args[++i]; break;
                case "--report" when i + 1 < args.Length: o.ReportFile = args[++i]; break;
            }
        }
        return o;
    }
}

/// <summary>
/// Headless startup verification used by CI (`LightWaveStudio.exe --self-test`) and by the
/// Phase-1 diagnostics screen. Exercises the same code the real application uses.
/// </summary>
public static class SelfTest
{
    public static readonly string[] RequiredSounds = { "startup", "shutdown", "click", "toggle", "success", "error", "warning", "import", "export", "notification" };

    public static async Task<(List<CheckResult> results, PortablePaths? paths)> RunAsync(SelfTestOptions o)
    {
        var r = new List<CheckResult>();
        void Add(string n, bool ok, string d, bool req = true) => r.Add(new CheckResult(n, ok, d, req));
        PortablePaths? paths = null;

        try
        {
            paths = PortablePaths.Resolve(dataRootOverride: o.DataRoot);
            FileLog.Init(paths.Logs);
            Add("portable paths", true, $"app={paths.AppDir} data={paths.DataRoot} fallback={paths.UsingFallback}");
        }
        catch (Exception ex) { Add("portable paths", false, ex.Message); return (r, null); }

        foreach (var (n, p) in new[] { ("config", paths.Config), ("data", paths.Data), ("cache", paths.Cache), ("logs", paths.Logs), ("projects", paths.Projects), ("plugins", paths.Plugins) })
            Add($"writable {n}/", PortablePaths.IsWritable(p), p);

        // assets resolved relative to the application directory
        var branding = new[] { "logo.svg", "logo-256.png", "LightWaveStudio.ico" };
        Add("branding assets", branding.All(f => File.Exists(Path.Combine(paths.Assets, "branding", f))), string.Join(", ", branding));
        var missingSounds = RequiredSounds.Where(s => !File.Exists(Path.Combine(paths.Assets, "sounds", s + ".wav"))).ToArray();
        Add("sound assets", missingSounds.Length == 0, missingSounds.Length == 0 ? $"{RequiredSounds.Length} files" : "missing: " + string.Join(", ", missingSounds));
        Add("theme assets", Directory.Exists(Path.Combine(paths.Assets, "themes")) && Directory.GetFiles(Path.Combine(paths.Assets, "themes"), "*.json").Length >= 6, "assets/themes/*.json");

        // SQLite (native e_sqlite3.dll via runtimes/win-x64/native)
        try
        {
            using var db = new Database(Path.Combine(paths.Data, "selftest.db"));
            var id = Guid.NewGuid().ToString("N");
            db.AddProfile(new Profile(id, "selftest", "#5eead4", PasswordHasher.Hash("pw"), DateTime.UtcNow));
            var ok = db.ListProfiles().Any(p => p.Id == id) && db.IntegrityCheck() == "ok";
            db.LogActivity("selftest", "run");
            Add("sqlite", ok, $"sqlite {db.SqliteVersion()}, integrity ok");
        }
        catch (Exception ex) { Add("sqlite", false, ex.Message); }
        TryDelete(Path.Combine(paths.Data, "selftest.db"), "-wal", "-shm");

        // security
        var h = PasswordHasher.Hash("correct horse");
        Add("password hashing", PasswordHasher.Verify("correct horse", h) && !PasswordHasher.Verify("wrong", h) && !h.Contains("correct"), "PBKDF2-SHA256 round-trip");

        // settings
        try
        {
            var svc = new SettingsService(Path.Combine(paths.Config, "selftest-settings.json"));
            svc.Save(new AppSettings { Accent = "#123456" });
            Add("settings", svc.Load().Accent == "#123456", "atomic JSON round-trip");
            TryDelete(Path.Combine(paths.Config, "selftest-settings.json"), ".bak", ".tmp");
        }
        catch (Exception ex) { Add("settings", false, ex.Message); }

        // native engine
        NativeLibraries.Initialize(paths.Native);
        var ver = ImageEngine.ProbeNative();
        var present = NativeLibraries.Exists(paths.Native, "ImageEngine");
        Add("native ImageEngine.dll", ver is not null, ver is not null ? ver : present ? "present but failed to load" : "not found (managed CPU fallback in use)", o.RequireNative);
        var buf = new byte[] { 100, 150, 200, 255 };
        var cpu = (byte[])buf.Clone(); ImageEngine.AdjustManaged(cpu, 1, 1, 0.5f, 10, 20);
        var any = (byte[])buf.Clone(); ImageEngine.Adjust(any, 1, 1, 0.5f, 10, 20);
        Add("image engine parity", cpu.Zip(any, (a, b) => Math.Abs(a - b) <= 1).All(x => x), "native vs managed results match (±1)");

        // ffmpeg
        try
        {
            var v = await Ffmpeg.VersionAsync(paths);
            Add("ffmpeg", v is not null, v ?? "libraries/ffmpeg/ffmpeg.exe not found or did not run", o.RequireFfmpeg);
        }
        catch (Exception ex) { Add("ffmpeg", false, ex.Message, o.RequireFfmpeg); }

        // plugins
        var host = new PluginHost();
        host.LoadAll(paths);
        Add("plugin host", host.Failures.Count == 0, $"{host.Loaded.Count} loaded, {host.Failures.Count} failed");

        return (r, paths);
    }

    public static bool Passed(IEnumerable<CheckResult> r) => r.All(c => c.Ok || !c.Required);

    public static string ToJson(IEnumerable<CheckResult> r) =>
        JsonSerializer.Serialize(new { passed = Passed(r), time = DateTime.UtcNow, checks = r }, new JsonSerializerOptions { WriteIndented = true });

    private static void TryDelete(string basePath, params string[] suffixes)
    {
        foreach (var s in new[] { "" }.Concat(suffixes))
            try { File.Delete(basePath + s); } catch { /* best effort */ }
    }
}
