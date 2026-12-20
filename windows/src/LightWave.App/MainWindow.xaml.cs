using System.IO;
using IOPath = System.IO.Path;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using LightWave.Core;

namespace LightWave.Studio;

public sealed record ProfileItem(Profile Profile)
{
    public string Name => Profile.Name;
    public string Initial => Profile.Name.Length > 0 ? Profile.Name[..1].ToUpperInvariant() : "?";
    public string Subtitle => Profile.PasswordHash is null ? "No password" : "Password protected";
    public Brush Brush => (Brush)new BrushConverter().ConvertFromString(Profile.Color)!;
}

public partial class MainWindow : Window
{
    private readonly Profile _guest = new("guest", "Guest", "#94a3b8", null, DateTime.UtcNow);
    private Profile? _pending;
    private bool _wavesBuilt;
    private static readonly IEasingFunction Ease = new CubicEase { EasingMode = EasingMode.EaseOut };

    private AnimationLevel Level => App.Settings.Animation;
    private TimeSpan D(double ms) => TimeSpan.FromMilliseconds(Level == AnimationLevel.Off ? 1 : Level == AnimationLevel.Reduced ? ms * 0.4 : ms);

    public MainWindow()
    {
        InitializeComponent();
        SourceInitialized += (_, _) => ApplyBackdrop();
        Loaded += async (_, _) => await StartAsync();
        SizeChanged += (_, _) => BuildWaves();
    }

    // ---------------------------------------------------------------- start-up
    private async Task StartAsync()
    {
        LoadLogos();
        BuildWaves();
        Sound.Play("startup");

        var profiles = App.Db.ListProfiles();
        await Task.Delay(Level == AnimationLevel.Off ? 150 : 1100); // loading indicator

        // Remembered, unprotected profile -> straight in
        var last = profiles.FirstOrDefault(p => p.Id == App.Settings.LastProfileId);
        if (App.Settings.RememberProfile && last is { PasswordHash: null }) { Enter(last); return; }

        ProfileList.ItemsSource = profiles.Select(p => new ProfileItem(p)).ToList();
        EmptyProfiles.Visibility = profiles.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        CreateExpander.IsExpanded = profiles.Count == 0;
        RememberBox.IsChecked = App.Settings.RememberProfile;

        Fade(LoadingPanel, 1, 0, 220, () => LoadingPanel.Visibility = Visibility.Collapsed);
        Card.Visibility = Visibility.Visible;
        Card.Opacity = 0;
        Fade(Card, 0, 1, 520);
        CardShift.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(28, 0, D(520)) { EasingFunction = Ease });
    }

    private void LoadLogos()
    {
        var logo = IOPath.Combine(App.Paths.Assets, "branding", "logo-256.png");
        if (!File.Exists(logo)) { FileLog.Warn("logo missing: " + logo); return; }
        var bmp = new BitmapImage();
        bmp.BeginInit();
        bmp.CacheOption = BitmapCacheOption.OnLoad; // do not keep the file locked
        bmp.UriSource = new Uri(logo);
        bmp.EndInit();
        bmp.Freeze();
        LogoLoading.Source = LogoCard.Source = LogoStatus.Source = bmp;
    }

    // ---------------------------------------------------------------- visuals
    private void ApplyBackdrop()
    {
        // Windows 11 22H2+: Mica/Acrylic backdrop behind the window. Silently skipped elsewhere.
        try
        {
            if (!App.Settings.GlassEffects || Environment.OSVersion.Version.Build < 22621) return;
            var hwnd = new WindowInteropHelper(this).Handle;
            HwndSource.FromHwnd(hwnd).CompositionTarget.BackgroundColor = Colors.Transparent;
            var m = new Margins { Left = -1, Right = -1, Top = -1, Bottom = -1 };
            if (DwmExtendFrameIntoClientArea(hwnd, ref m) != 0) return;
            int dark = 1, kind = 3; // DWMSBT_TRANSIENTWINDOW (acrylic)
            DwmSetWindowAttribute(hwnd, 20, ref dark, sizeof(int));
            if (DwmSetWindowAttribute(hwnd, 38, ref kind, sizeof(int)) == 0)
            {
                Root.Background = new LinearGradientBrush(Color.FromArgb(0xB8, 0x0A, 0x0E, 0x22), Color.FromArgb(0xB0, 0x1D, 0x12, 0x45), 45);
                Background = Brushes.Transparent;
            }
        }
        catch (Exception ex) { FileLog.Warn("Backdrop unavailable: " + ex.Message); }
    }

    [StructLayout(LayoutKind.Sequential)] private struct Margins { public int Left, Right, Top, Bottom; }
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int value, int size);
    [DllImport("dwmapi.dll")] private static extern int DwmExtendFrameIntoClientArea(IntPtr hwnd, ref Margins m);

    private void BuildWaves()
    {
        if (!IsLoaded && ActualWidth < 10) return;
        double w = Math.Max(ActualWidth, 400), h = Math.Max(ActualHeight, 300);
        WaveCanvas.Children.Clear();
        int count = Level == AnimationLevel.Reduced ? 2 : 3;
        for (int i = 0; i < count; i++)
        {
            // Two periods wide; sliding by one period gives a seamless loop.
            int cycles = i + 1;
            double amp = 38 + i * 16, baseY = h * (0.45 + i * 0.16);
            var fig = new PathFigure { StartPoint = new Point(0, baseY) };
            for (double x = 0; x <= w * 2; x += 10)
                fig.Segments.Add(new LineSegment(new Point(x, baseY + Math.Sin(2 * Math.PI * cycles * x / w) * amp), true));
            var geo = new PathGeometry(); geo.Figures.Add(fig); geo.Freeze();
            var shift = new TranslateTransform();
            var path = new System.Windows.Shapes.Path
            {
                Data = geo, StrokeThickness = 2.4 - i * 0.5, Opacity = 0.55 - i * 0.14, RenderTransform = shift, IsHitTestVisible = false,
                Stroke = new LinearGradientBrush(
                    new GradientStopCollection { new(Color.FromRgb(0x5E, 0xEA, 0xD4), 0), new(Color.FromRgb(0x8B, 0x5C, 0xF6), 1) }, new Point(0, 0), new Point(1, 0)),
            };
            WaveCanvas.Children.Add(path);
            if (Level != AnimationLevel.Off)
                shift.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(0, -w, TimeSpan.FromSeconds(16 + i * 6)) { RepeatBehavior = RepeatBehavior.Forever });
        }
        _wavesBuilt = true;
    }

    private void Fade(UIElement e, double from, double to, double ms, Action? done = null)
    {
        var a = new DoubleAnimation(from, to, D(ms)) { EasingFunction = Ease };
        if (done is not null) a.Completed += (_, _) => done();
        e.BeginAnimation(OpacityProperty, a);
    }

    // ---------------------------------------------------------------- login
    private void ProfileList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        if (ProfileList.SelectedItem is not ProfileItem item) return;
        if (item.Profile.PasswordHash is null) { Enter(item.Profile); return; }
        _pending = item.Profile;
        PasswordError.Text = "";
        PasswordInput.Password = "";
        PasswordPanel.Visibility = Visibility.Visible;
        PasswordInput.Focus();
    }

    private void PasswordInput_KeyDown(object sender, KeyEventArgs e) { if (e.Key == Key.Enter) Unlock_Click(sender, e); }

    private void Unlock_Click(object sender, RoutedEventArgs e)
    {
        if (_pending?.PasswordHash is { } hash && PasswordHasher.Verify(PasswordInput.Password, hash)) { Enter(_pending); return; }
        PasswordError.Text = "Incorrect password";
        Sound.Play("error");
    }

    private void Create_Click(object sender, RoutedEventArgs e)
    {
        var name = NewName.Text.Trim();
        if (name.Length == 0) { CreateError.Text = "Please enter a profile name"; Sound.Play("warning"); return; }
        string[] colors = { "#5eead4", "#8b5cf6", "#f472b6", "#fbbf24", "#60a5fa", "#fb7185" };
        var hash = string.IsNullOrEmpty(NewPassword.Password) ? null : PasswordHasher.Hash(NewPassword.Password);
        var p = new Profile(Guid.NewGuid().ToString("N"), name, colors[Random.Shared.Next(colors.Length)], hash, DateTime.UtcNow);
        App.Db.AddProfile(p);
        Sound.Play("success");
        Enter(p);
    }

    private void Guest_Click(object sender, RoutedEventArgs e) => Enter(_guest, remember: false);

    private void Enter(Profile p, bool? remember = null)
    {
        bool keep = remember ?? RememberBox.IsChecked == true;
        App.Settings.RememberProfile = keep;
        App.Settings.LastProfileId = keep && p.Id != "guest" ? p.Id : null;
        App.SettingsStore.Save(App.Settings);
        App.Db.LogActivity("session", "sign-in " + (p.Id == "guest" ? "guest" : "profile"));

        WelcomeText.Text = $"Welcome, {p.Name}";
        RefreshStatus();
        LoadingPanel.Visibility = Visibility.Collapsed;
        Fade(Card, Card.Opacity, 0, 180, () => Card.Visibility = Visibility.Collapsed);
        StatusView.Visibility = Visibility.Visible;
        StatusView.Opacity = 0;
        Fade(StatusView, 0, 1, 420);
        if (!_wavesBuilt) BuildWaves();
    }

    private void SignOut_Click(object sender, RoutedEventArgs e)
    {
        Sound.Play("shutdown");
        App.Settings.LastProfileId = null;
        App.SettingsStore.Save(App.Settings);
        System.Diagnostics.Process.Start(Environment.ProcessPath!);
        Application.Current.Shutdown();
    }

    // ---------------------------------------------------------------- diagnostics view
    private void RefreshStatus()
    {
        var p = App.Paths;
        StatusText.Text =
            $"Mode           : {(p.UsingFallback ? "per-user fallback (app folder not writable)" : "PORTABLE (data stored next to the exe)")}\n" +
            $"App folder     : {p.AppDir}\n" +
            $"Data root      : {p.DataRoot}\n" +
            $"Projects       : {p.Projects}\n" +
            $"Cache          : {p.Cache}\n" +
            $"Backup         : {p.Backup}\n" +
            $"Database       : {p.DatabaseFile}  (SQLite {App.Db.SqliteVersion()})\n" +
            $"Image engine   : {(ImageEngine.NativeAvailable ? "native C++ (ImageEngine.dll)" : "managed CPU fallback")}\n" +
            $"FFmpeg         : {(Ffmpeg.Find(p) is null ? "not bundled in this build" : "libraries\\ffmpeg\\ffmpeg.exe")}\n" +
            $"Plugins        : {App.Plugins.Loaded.Count} loaded, {App.Plugins.Failures.Count} failed";
    }

    private async void SelfTest_Click(object sender, RoutedEventArgs e)
    {
        CheckList.Items.Clear();
        var (results, _) = await SelfTest.RunAsync(new SelfTestOptions { DataRoot = App.Paths.DataRoot });
        foreach (var r in results)
            CheckList.Items.Add(new TextBlock { Text = $"{(r.Ok ? "✔" : r.Required ? "✘" : "–")} {r.Name,-24} {r.Detail}", Foreground = r.Ok ? Brushes.LightGreen : r.Required ? Brushes.IndianRed : Brushes.Goldenrod });
        Sound.Play(SelfTest.Passed(results) ? "success" : "error");
    }

    private void OpenData_Click(object sender, RoutedEventArgs e) =>
        Process.Start(new ProcessStartInfo("explorer.exe", $"\"{App.Paths.DataRoot}\"") { UseShellExecute = true });
}
