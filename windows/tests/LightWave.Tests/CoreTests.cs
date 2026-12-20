using LightWave.Core;
using Xunit;

namespace LightWave.Tests;

public sealed class TempDir : IDisposable
{
    public string Path { get; } = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "lw-test-" + Guid.NewGuid().ToString("N"));
    public TempDir() => Directory.CreateDirectory(Path);
    public void Dispose() { try { Directory.Delete(Path, true); } catch { /* ignore */ } }
}

public class PasswordHasherTests
{
    [Fact]
    public void Hash_then_verify_succeeds_and_wrong_password_fails()
    {
        var h = PasswordHasher.Hash("s3cret!", iterations: 1000);
        Assert.True(PasswordHasher.Verify("s3cret!", h));
        Assert.False(PasswordHasher.Verify("S3cret!", h));
    }

    [Fact]
    public void Hash_never_contains_plaintext_and_is_salted()
    {
        var a = PasswordHasher.Hash("hunter2", 1000);
        var b = PasswordHasher.Hash("hunter2", 1000);
        Assert.DoesNotContain("hunter2", a);
        Assert.NotEqual(a, b);
    }

    [Theory]
    [InlineData("")]
    [InlineData("garbage")]
    [InlineData("pbkdf2-sha256$x$y$z")]
    public void Malformed_hash_is_rejected(string stored) => Assert.False(PasswordHasher.Verify("x", stored));
}

public class PortablePathsTests
{
    [Fact]
    public void Resolve_creates_portable_folders_next_to_app()
    {
        using var t = new TempDir();
        var p = PortablePaths.Resolve(appDir: t.Path);
        Assert.False(p.UsingFallback);
        foreach (var d in new[] { p.Config, p.Data, p.Cache, p.Logs, p.Projects, p.Plugins, p.Backup })
        {
            Assert.True(Directory.Exists(d), d);
            Assert.StartsWith(t.Path, d);
        }
    }

    [Fact]
    public void Assets_are_resolved_relative_to_app_dir() =>
        Assert.Equal(Path.Combine(Path.GetFullPath(AppContext.BaseDirectory), "assets"), PortablePaths.Resolve(dataRootOverride: Path.Combine(Path.GetTempPath(), "lw-x-" + Guid.NewGuid().ToString("N"))).Assets);

    [Fact]
    public void Overrides_are_applied_relative_to_data_root()
    {
        using var t = new TempDir();
        var first = PortablePaths.Resolve(appDir: t.Path);
        first.SaveOverrides("fastcache", "mywork", null);
        var again = PortablePaths.Resolve(appDir: t.Path);
        Assert.Equal(Path.Combine(t.Path, "fastcache"), again.Cache);
        Assert.Equal(Path.Combine(t.Path, "mywork"), again.Projects);
    }

    [Fact]
    public void Corrupt_overrides_file_does_not_block_startup()
    {
        using var t = new TempDir();
        var p = PortablePaths.Resolve(appDir: t.Path);
        File.WriteAllText(Path.Combine(p.Config, "paths.json"), "{ not json");
        var again = PortablePaths.Resolve(appDir: t.Path);
        Assert.Equal(Path.Combine(t.Path, "cache"), again.Cache);
    }
}

public class SettingsTests
{
    [Fact]
    public void Round_trips_and_keeps_backup_on_second_save()
    {
        using var t = new TempDir();
        var f = Path.Combine(t.Path, "settings.json");
        var svc = new SettingsService(f);
        svc.Save(new AppSettings { Accent = "#112233", Animation = AnimationLevel.Reduced });
        svc.Save(new AppSettings { Accent = "#445566" });
        Assert.Equal("#445566", svc.Load().Accent);
        Assert.True(File.Exists(f + ".bak"));
    }

    [Fact]
    public void Corrupt_settings_are_quarantined_not_deleted()
    {
        using var t = new TempDir();
        var f = Path.Combine(t.Path, "settings.json");
        File.WriteAllText(f, "{{{");
        var s = new SettingsService(f).Load();
        Assert.Equal("glass", s.ThemeId);
        Assert.Single(Directory.GetFiles(t.Path, "settings.json.corrupt-*"));
    }
}

public class DatabaseTests
{
    [Fact]
    public void Profiles_persist_and_integrity_is_ok()
    {
        using var t = new TempDir();
        var file = Path.Combine(t.Path, "x.db");
        using (var db = new Database(file))
        {
            db.AddProfile(new Profile("1", "Alex", "#fff", PasswordHasher.Hash("a", 1000), DateTime.UtcNow));
            db.LogActivity("photo", "open");
        }
        using var db2 = new Database(file);
        Assert.Equal("Alex", Assert.Single(db2.ListProfiles()).Name);
        Assert.Equal(1, db2.CountActivity());
        Assert.Equal("ok", db2.IntegrityCheck());
    }
}

public class ImageEngineTests
{
    [Fact]
    public void Neutral_adjustment_is_identity()
    {
        var px = new byte[] { 10, 128, 250, 255, 0, 0, 0, 255 };
        var copy = (byte[])px.Clone();
        ImageEngine.AdjustManaged(copy, 2, 1, 0, 0, 0);
        Assert.Equal(px, copy);
    }

    [Fact]
    public void Plus_one_EV_doubles_midtones_and_keeps_alpha()
    {
        var px = new byte[] { 50, 50, 50, 200 };
        ImageEngine.AdjustManaged(px, 1, 1, 1, 0, 0);
        Assert.InRange(px[0], 99, 101);
        Assert.Equal(200, px[3]);
    }

    [Fact]
    public void Minus_100_saturation_gives_gray()
    {
        var px = new byte[] { 255, 0, 0, 255 };
        ImageEngine.AdjustManaged(px, 1, 1, 0, 0, -100);
        Assert.Equal(px[0], px[1]);
        Assert.Equal(px[1], px[2]);
    }

    [Fact]
    public void Adjust_falls_back_to_managed_when_native_missing()
    {
        var px = new byte[] { 50, 50, 50, 255 };
        ImageEngine.Adjust(px, 1, 1, 1, 0, 0); // NativeAvailable is false in unit tests
        Assert.InRange(px[0], 99, 101);
    }
}
