using System.IO;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls.Primitives;
using LightWave.Core;

namespace LightWave.Studio;

public partial class App : Application
{
    public static PortablePaths Paths { get; private set; } = null!;
    public static AppSettings Settings { get; set; } = new();
    public static SettingsService SettingsStore { get; private set; } = null!;
    public static Database Db { get; private set; } = null!;
    public static PluginHost Plugins { get; } = new();

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        // Headless verification used by CI:  LightWaveStudio.exe --self-test [--require-native] [--require-ffmpeg] [--report file]
        if (e.Args.Contains("--self-test"))
        {
            var opts = SelfTestOptions.Parse(e.Args);
            int code;
            try
            {
                // Run outside WPF's UI SynchronizationContext. Blocking OnStartup while an async
                // self-test captures the UI context can deadlock until the verifier times out.
                var (results, paths) = Task.Run(() => SelfTest.RunAsync(opts)).GetAwaiter().GetResult();
                var report = opts.ReportFile ?? Path.Combine(paths?.Logs ?? Path.GetTempPath(), "selftest.json");
                Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(report))!);
                File.WriteAllText(report, SelfTest.ToJson(results));
                code = SelfTest.Passed(results) ? 0 : 1;
            }
            catch (Exception ex)
            {
                try { File.WriteAllText(opts.ReportFile ?? Path.Combine(Path.GetTempPath(), "lightwave-selftest-crash.txt"), ex.ToString()); } catch { }
                code = 2;
            }
            Environment.Exit(code);
            return;
        }

        string? dataRoot = null;
        var i = Array.IndexOf(e.Args, "--data-root");
        if (i >= 0 && i + 1 < e.Args.Length) dataRoot = e.Args[i + 1];

        try
        {
            Paths = PortablePaths.Resolve(dataRootOverride: dataRoot);
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                "LightWave Studio could not find a writable place to store your data.\n\n" + ex.Message +
                "\n\nExtract the ZIP to a folder you can write to (for example Documents or Desktop), or start the app with  --data-root \"C:\\path\\to\\folder\".",
                "LightWave Studio", MessageBoxButton.OK, MessageBoxImage.Error);
            Shutdown(2);
            return;
        }

        FileLog.Init(Paths.Logs);
        FileLog.Info($"Starting LightWave Studio {typeof(App).Assembly.GetName().Version} from {Paths.AppDir}; data={Paths.DataRoot}");
        DispatcherUnhandledException += (_, a) =>
        {
            FileLog.Error("Unhandled UI exception", a.Exception);
            MessageBox.Show($"An unexpected error occurred and was logged to:\n{Paths.Logs}\n\n{a.Exception.Message}", "LightWave Studio", MessageBoxButton.OK, MessageBoxImage.Warning);
            a.Handled = true;
        };

        if (Paths.UsingFallback)
            MessageBox.Show(Paths.FallbackReason + $"\n\nData folder:\n{Paths.DataRoot}", "LightWave Studio — safe data location", MessageBoxButton.OK, MessageBoxImage.Information);

        try
        {
            NativeLibraries.Initialize(Paths.Native);
            var native = ImageEngine.ProbeNative();
            FileLog.Info(native is null ? "ImageEngine: managed fallback" : $"ImageEngine: {native}");

            SettingsStore = new SettingsService(Paths.SettingsFile);
            Settings = SettingsStore.Load();
            Db = new Database(Paths.DatabaseFile);
            Plugins.LoadAll(Paths);
        }
        catch (Exception ex)
        {
            FileLog.Error("Startup failure", ex);
            MessageBox.Show("LightWave Studio could not start:\n\n" + ex.Message + $"\n\nDetails were written to {Paths.Logs}", "LightWave Studio", MessageBoxButton.OK, MessageBoxImage.Error);
            Shutdown(3);
            return;
        }

        // Global click sound (respects Settings.SoundEnabled)
        EventManager.RegisterClassHandler(typeof(ButtonBase), ButtonBase.ClickEvent, new RoutedEventHandler((_, _) => Sound.Play("click")));

        new MainWindow().Show();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        try { SettingsStore?.Save(Settings); } catch (Exception ex) { FileLog.Error("Could not save settings", ex); }
        Db?.Dispose();
        FileLog.Info("Shutdown");
        base.OnExit(e);
    }
}
