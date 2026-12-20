using System.Text.Json;

namespace LightWave.Core;

public enum AnimationLevel { Full, Reduced, Off }

/// <summary>User settings. Mirrors the settings model of the web edition.</summary>
public sealed class AppSettings
{
    public int SchemaVersion { get; set; } = 1;
    public string ThemeId { get; set; } = "glass";
    public string Accent { get; set; } = "#5eead4";
    public double Transparency { get; set; } = 0.55;   // panel opacity when glass is on
    public double Blur { get; set; } = 22;             // px
    public bool GlassEffects { get; set; } = true;
    public string BackgroundStyle { get; set; } = "waves";
    public double InterfaceScale { get; set; } = 1.0;
    public AnimationLevel Animation { get; set; } = AnimationLevel.Full;
    public bool SoundEnabled { get; set; } = true;
    public double Volume { get; set; } = 0.5;
    public bool RememberProfile { get; set; } = true;
    public string? LastProfileId { get; set; }
    public bool PortableMode { get; set; } = true;
}

public sealed class SettingsService
{
    private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() } };
    private readonly string _file;
    public SettingsService(string file) => _file = file;

    public AppSettings Load()
    {
        if (!File.Exists(_file)) return new AppSettings();
        try
        {
            return JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(_file), Json) ?? new AppSettings();
        }
        catch (JsonException)
        {
            // Preserve the unreadable file instead of silently overwriting it.
            var quarantine = $"{_file}.corrupt-{DateTime.UtcNow:yyyyMMddHHmmss}";
            File.Move(_file, quarantine, overwrite: true);
            FileLog.Warn($"settings.json was unreadable; moved to {quarantine}. Using defaults.");
            return new AppSettings();
        }
    }

    public void Save(AppSettings s) => AtomicFile.WriteAllText(_file, JsonSerializer.Serialize(s, Json));
}
