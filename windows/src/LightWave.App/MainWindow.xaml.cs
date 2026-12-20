using System;
using System.IO;
using System.Threading.Tasks;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using LightWave.Core;

namespace LightWave.Studio;

public partial class MainWindow : Window
{
    private bool _started;

    public MainWindow()
    {
        InitializeComponent();
        Loaded += async (_, _) => await LoadWorkspaceAsync();
    }

    private async Task LoadWorkspaceAsync()
    {
        if (_started) return;
        _started = true;

        try
        {
            var webRoot = Path.Combine(AppContext.BaseDirectory, "webui");
            var index = Path.Combine(webRoot, "index.html");
            if (!File.Exists(index))
                throw new FileNotFoundException("The bundled web workspace was not found. The build must include the webui folder.", index);

            // Keep browser storage, profiles and preferences inside the portable data root.
            var userData = Path.Combine(App.Paths.DataRoot, "webview2");
            Directory.CreateDirectory(userData);

            var environment = await CoreWebView2Environment.CreateAsync(null, userData);
            await AppWebView.EnsureCoreWebView2Async(environment);
            AppWebView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
            AppWebView.CoreWebView2.Settings.AreDevToolsEnabled = false;
            AppWebView.CoreWebView2.Settings.IsStatusBarEnabled = false;

            // Serve the bundled SPA from a stable HTTPS origin so localStorage and browser APIs
            // work consistently while the app remains fully offline.
            AppWebView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                "app.lightwave.local", webRoot, CoreWebView2HostResourceAccessKind.Allow);
            AppWebView.Source = new Uri("https://app.lightwave.local/index.html");
        }
        catch (Exception ex)
        {
            FileLog.Error("Could not initialize the LightWave workspace", ex);
            StartupError.Text = ex.Message;
            StartupFallback.Visibility = Visibility.Visible;
        }
    }
}