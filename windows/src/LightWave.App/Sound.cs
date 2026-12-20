using System.IO;
using System.Media;

namespace LightWave.Studio;

/// <summary>Plays the bundled WAV cues from assets/sounds (no external downloads).</summary>
public static class Sound
{
    private static readonly Dictionary<string, SoundPlayer> Cache = new();

    public static void Play(string name)
    {
        if (!App.Settings.SoundEnabled) return;
        try
        {
            if (!Cache.TryGetValue(name, out var p))
            {
                var file = Path.Combine(App.Paths.Assets, "sounds", name + ".wav");
                if (!File.Exists(file)) return;
                p = new SoundPlayer(file);
                p.Load();
                Cache[name] = p;
            }
            p.Play(); // asynchronous
        }
        catch (Exception ex) { LightWave.Core.FileLog.Warn($"Sound '{name}' failed: {ex.Message}"); }
    }
}
