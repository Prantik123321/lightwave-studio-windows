using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;

namespace LightWave.Core;

/// <summary>
/// Resolves LightWave's own native DLLs (ImageEngine, VideoEngine, GraphicsEngine) from the portable
/// native/ folder, never from PATH or an absolute location.
/// </summary>
public static class NativeLibraries
{
    private static string _nativeDir = "";
    private static bool _installed;
    public static readonly string[] Known = { "ImageEngine", "VideoEngine", "GraphicsEngine" };

    public static void Initialize(string nativeDir)
    {
        _nativeDir = nativeDir;
        if (_installed) return;
        _installed = true;
        NativeLibrary.SetDllImportResolver(typeof(NativeLibraries).Assembly, Resolve);
    }

    private static IntPtr Resolve(string name, Assembly asm, DllImportSearchPath? path)
    {
        if (Array.IndexOf(Known, name) < 0) return IntPtr.Zero; // let the runtime handle everything else
        var file = Path.Combine(_nativeDir, name + ".dll");
        return File.Exists(file) && NativeLibrary.TryLoad(file, out var h) ? h : IntPtr.Zero;
    }

    public static bool Exists(string nativeDir, string name) => File.Exists(Path.Combine(nativeDir, name + ".dll"));
}

/// <summary>Native image engine with a managed CPU fallback (identical maths) when the DLL is unavailable.</summary>
public static class ImageEngine
{
    [DllImport("ImageEngine", CallingConvention = CallingConvention.Cdecl)]
    private static extern IntPtr lw_engine_version();

    [DllImport("ImageEngine", CallingConvention = CallingConvention.Cdecl)]
    private static extern int lw_image_adjust([In, Out] byte[] rgba, int width, int height, float exposureEv, float contrast, float saturation);

    public static bool NativeAvailable { get; private set; }

    /// <summary>Probe the native DLL. Returns its version string, or null if it cannot be loaded.</summary>
    public static string? ProbeNative()
    {
        try
        {
            var v = Marshal.PtrToStringAnsi(lw_engine_version());
            NativeAvailable = v is not null;
            return v;
        }
        catch (Exception ex) when (ex is DllNotFoundException or EntryPointNotFoundException or BadImageFormatException)
        {
            NativeAvailable = false;
            FileLog.Warn($"Native ImageEngine unavailable, using managed CPU fallback: {ex.Message}");
            return null;
        }
    }

    /// <summary>Adjust exposure (EV), contrast (-100..100) and saturation (-100..100) of RGBA8 pixels in place.</summary>
    public static void Adjust(byte[] rgba, int width, int height, float exposureEv, float contrast, float saturation)
    {
        if (rgba.Length < (long)width * height * 4) throw new ArgumentException("Buffer too small", nameof(rgba));
        if (NativeAvailable && lw_image_adjust(rgba, width, height, exposureEv, contrast, saturation) == 0) return;
        AdjustManaged(rgba, width, height, exposureEv, contrast, saturation);
    }

    public static void AdjustManaged(byte[] px, int width, int height, float ev, float contrast, float saturation)
    {
        float ex = MathF.Pow(2f, ev), k = 1f + contrast / 100f, s = 1f + saturation / 100f;
        for (long i = 0, n = (long)width * height * 4; i < n; i += 4)
        {
            float r = px[i] / 255f * ex, g = px[i + 1] / 255f * ex, b = px[i + 2] / 255f * ex;
            r = Clamp01(r); g = Clamp01(g); b = Clamp01(b);
            r = Clamp01((r - .5f) * k + .5f); g = Clamp01((g - .5f) * k + .5f); b = Clamp01((b - .5f) * k + .5f);
            float l = 0.2126f * r + 0.7152f * g + 0.0722f * b;
            r = Clamp01(l + (r - l) * s); g = Clamp01(l + (g - l) * s); b = Clamp01(l + (b - l) * s);
            px[i] = (byte)(r * 255f + .5f); px[i + 1] = (byte)(g * 255f + .5f); px[i + 2] = (byte)(b * 255f + .5f);
        }
    }

    private static float Clamp01(float v) => v < 0 ? 0 : v > 1 ? 1 : v;
}

/// <summary>Finds and runs the bundled FFmpeg (libraries/ffmpeg). Never uses PATH.</summary>
public static class Ffmpeg
{
    public static string? Find(PortablePaths p)
    {
        var exe = Path.Combine(p.FfmpegDir, "ffmpeg.exe");
        return File.Exists(exe) ? exe : null;
    }

    public static async Task<string?> VersionAsync(PortablePaths p, CancellationToken ct = default)
    {
        var exe = Find(p);
        if (exe is null) return null;
        var psi = new ProcessStartInfo(exe, "-hide_banner -version")
        {
            RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = p.FfmpegDir,
        };
        using var proc = Process.Start(psi);
        if (proc is null) return null;
        var line = await proc.StandardOutput.ReadLineAsync(ct);
        await proc.WaitForExitAsync(ct);
        return proc.ExitCode == 0 ? line : null;
    }
}
