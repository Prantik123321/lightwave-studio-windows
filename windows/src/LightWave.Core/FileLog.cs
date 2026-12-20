namespace LightWave.Core;

/// <summary>Minimal thread-safe daily-rolling file log in the portable logs/ folder. Logging never throws.</summary>
public static class FileLog
{
    private static readonly object Gate = new();
    private static string? _dir;

    public static void Init(string logsDir, int keepDays = 14)
    {
        _dir = logsDir;
        try
        {
            Directory.CreateDirectory(logsDir);
            foreach (var f in Directory.EnumerateFiles(logsDir, "lightwave-*.log"))
                if (File.GetLastWriteTimeUtc(f) < DateTime.UtcNow.AddDays(-keepDays)) File.Delete(f);
        }
        catch { /* ignore */ }
    }

    public static void Info(string m) => Write("INFO", m);
    public static void Warn(string m) => Write("WARN", m);
    public static void Error(string m, Exception? ex = null) => Write("ERROR", ex is null ? m : $"{m}\n{ex}");

    private static void Write(string level, string message)
    {
        if (_dir is null) return;
        try
        {
            lock (Gate)
                File.AppendAllText(Path.Combine(_dir, $"lightwave-{DateTime.Now:yyyyMMdd}.log"),
                    $"{DateTime.Now:HH:mm:ss.fff} [{level}] {message}{Environment.NewLine}");
        }
        catch { /* logging must never crash the app */ }
    }
}
