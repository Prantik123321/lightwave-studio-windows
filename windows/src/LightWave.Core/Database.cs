using Microsoft.Data.Sqlite;

namespace LightWave.Core;

public sealed record Profile(string Id, string Name, string Color, string? PasswordHash, DateTime Created);

/// <summary>SQLite storage (data/lightwave.db). Schema is versioned via PRAGMA user_version.</summary>
public sealed class Database : IDisposable
{
    private const int SchemaVersion = 1;
    private readonly SqliteConnection _c;

    public Database(string file)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        _c = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = file, Mode = SqliteOpenMode.ReadWriteCreate, Pooling = false }.ToString());
        _c.Open();
        Exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;");
        Migrate();
    }

    private void Migrate()
    {
        var v = Convert.ToInt32(Scalar("PRAGMA user_version;"));
        if (v < 1)
        {
            Exec("""
                CREATE TABLE profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, color TEXT NOT NULL, password_hash TEXT NULL, created TEXT NOT NULL);
                CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, path TEXT NOT NULL, modified TEXT NOT NULL);
                CREATE TABLE activity (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, module TEXT NOT NULL, action TEXT NOT NULL);
                CREATE INDEX idx_activity_ts ON activity(ts);
                """);
        }
        Exec($"PRAGMA user_version={SchemaVersion};");
    }

    public void AddProfile(Profile p)
    {
        using var cmd = _c.CreateCommand();
        cmd.CommandText = "INSERT INTO profiles(id,name,color,password_hash,created) VALUES($i,$n,$c,$h,$t)";
        cmd.Parameters.AddWithValue("$i", p.Id);
        cmd.Parameters.AddWithValue("$n", p.Name);
        cmd.Parameters.AddWithValue("$c", p.Color);
        cmd.Parameters.AddWithValue("$h", (object?)p.PasswordHash ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$t", p.Created.ToString("O"));
        cmd.ExecuteNonQuery();
    }

    public List<Profile> ListProfiles()
    {
        var list = new List<Profile>();
        using var cmd = _c.CreateCommand();
        cmd.CommandText = "SELECT id,name,color,password_hash,created FROM profiles ORDER BY created";
        using var r = cmd.ExecuteReader();
        while (r.Read())
            list.Add(new Profile(r.GetString(0), r.GetString(1), r.GetString(2), r.IsDBNull(3) ? null : r.GetString(3), DateTime.Parse(r.GetString(4), null, System.Globalization.DateTimeStyles.RoundtripKind)));
        return list;
    }

    public void DeleteProfile(string id)
    {
        using var cmd = _c.CreateCommand();
        cmd.CommandText = "DELETE FROM profiles WHERE id=$i";
        cmd.Parameters.AddWithValue("$i", id);
        cmd.ExecuteNonQuery();
    }

    public void LogActivity(string module, string action)
    {
        using var cmd = _c.CreateCommand();
        cmd.CommandText = "INSERT INTO activity(ts,module,action) VALUES($t,$m,$a)";
        cmd.Parameters.AddWithValue("$t", DateTime.UtcNow.ToString("O"));
        cmd.Parameters.AddWithValue("$m", module);
        cmd.Parameters.AddWithValue("$a", action);
        cmd.ExecuteNonQuery();
    }

    public long CountActivity() => Convert.ToInt64(Scalar("SELECT COUNT(*) FROM activity;"));
    public string IntegrityCheck() => Convert.ToString(Scalar("PRAGMA integrity_check;")) ?? "unknown";
    public string SqliteVersion() => Convert.ToString(Scalar("SELECT sqlite_version();")) ?? "?";

    private void Exec(string sql) { using var c = _c.CreateCommand(); c.CommandText = sql; c.ExecuteNonQuery(); }
    private object? Scalar(string sql) { using var c = _c.CreateCommand(); c.CommandText = sql; return c.ExecuteScalar(); }

    public void Dispose() => _c.Dispose();
}
