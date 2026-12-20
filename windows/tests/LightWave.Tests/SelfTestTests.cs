using LightWave.Core;
using Xunit;

namespace LightWave.Tests;

/// <summary>Runs the exact SelfTest that CI runs against LightWaveStudio.exe, with the real assets copied next to the test binaries.</summary>
public class SelfTestTests
{
    [Fact]
    public async Task SelfTest_passes_with_bundled_assets()
    {
        using var t = new TempDir();
        var (results, _) = await SelfTest.RunAsync(new SelfTestOptions { DataRoot = t.Path });
        var failed = results.Where(r => !r.Ok && r.Required).Select(r => $"{r.Name}: {r.Detail}").ToList();
        Assert.True(failed.Count == 0, "Self-test failures:\n" + string.Join("\n", failed));
        Assert.Contains(results, r => r.Name == "sqlite" && r.Ok);
        Assert.Contains(results, r => r.Name == "sound assets" && r.Ok);
    }

    [Fact]
    public async Task SelfTest_requiring_native_fails_when_dll_missing()
    {
        using var t = new TempDir();
        var (results, _) = await SelfTest.RunAsync(new SelfTestOptions { DataRoot = t.Path, RequireNative = true });
        Assert.False(SelfTest.Passed(results));
    }

    [Fact]
    public void Report_json_contains_passed_flag()
    {
        var json = SelfTest.ToJson(new[] { new CheckResult("x", true, "ok") });
        Assert.Contains("\"passed\": true", json);
    }

    [Fact]
    public async Task Plugin_host_loads_nothing_from_empty_folder_and_survives_bad_plugin()
    {
        using var t = new TempDir();
        var paths = PortablePaths.Resolve(appDir: t.Path);
        var bad = Path.Combine(paths.Plugins, "broken");
        Directory.CreateDirectory(bad);
        await File.WriteAllTextAsync(Path.Combine(bad, "plugin.json"), "{\"entry\":\"Missing.dll\"}");
        var host = new PluginHost();
        host.LoadAll(paths);
        Assert.Empty(host.Loaded);
        Assert.Single(host.Failures);
    }
}
