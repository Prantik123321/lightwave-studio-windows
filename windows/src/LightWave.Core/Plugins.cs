using System.Reflection;
using System.Runtime.Loader;
using System.Text.Json;

namespace LightWave.Core;

/// <summary>Contract implemented by LightWave plugins (drop a folder into plugins/).</summary>
public interface ILightWavePlugin
{
    string Id { get; }
    string Name { get; }
    Version Version { get; }
    void Initialize(IPluginContext context);
}

public interface IPluginContext
{
    PortablePaths Paths { get; }
    void Log(string message);
}

public sealed record LoadedPlugin(string Id, string Name, Version Version, string Folder);
public sealed record PluginFailure(string Folder, string Error);

/// <summary>
/// Plugin layout:  plugins/&lt;folder&gt;/plugin.json  {"entry":"MyPlugin.dll"}  + the DLL and its dependencies.
/// Each plugin loads in its own collectible AssemblyLoadContext; a faulty plugin never crashes the app.
/// </summary>
public sealed class PluginHost
{
    private sealed class Ctx : IPluginContext
    {
        public Ctx(PortablePaths p, string id) { Paths = p; _id = id; }
        private readonly string _id;
        public PortablePaths Paths { get; }
        public void Log(string message) => FileLog.Info($"[plugin:{_id}] {message}");
    }

    private sealed class PluginLoadContext : AssemblyLoadContext
    {
        private readonly AssemblyDependencyResolver _resolver;
        public PluginLoadContext(string path) : base(Path.GetFileNameWithoutExtension(path), isCollectible: true) => _resolver = new AssemblyDependencyResolver(path);
        protected override Assembly? Load(AssemblyName name)
        {
            if (name.Name == typeof(ILightWavePlugin).Assembly.GetName().Name) return null; // share contracts with the host
            var p = _resolver.ResolveAssemblyToPath(name);
            return p is null ? null : LoadFromAssemblyPath(p);
        }
    }

    public List<LoadedPlugin> Loaded { get; } = new();
    public List<PluginFailure> Failures { get; } = new();

    public void LoadAll(PortablePaths paths)
    {
        if (!Directory.Exists(paths.Plugins)) return;
        foreach (var dir in Directory.EnumerateDirectories(paths.Plugins))
        {
            try
            {
                var manifest = Path.Combine(dir, "plugin.json");
                if (!File.Exists(manifest)) continue;
                var entry = JsonDocument.Parse(File.ReadAllText(manifest)).RootElement.GetProperty("entry").GetString()
                            ?? throw new InvalidDataException("plugin.json has no 'entry'");
                var dll = Path.GetFullPath(Path.Combine(dir, entry));
                if (!dll.StartsWith(Path.GetFullPath(dir), StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("entry escapes the plugin folder");
                var asm = new PluginLoadContext(dll).LoadFromAssemblyPath(dll);
                foreach (var t in asm.GetTypes().Where(t => typeof(ILightWavePlugin).IsAssignableFrom(t) && !t.IsAbstract))
                {
                    var plugin = (ILightWavePlugin)Activator.CreateInstance(t)!;
                    plugin.Initialize(new Ctx(paths, plugin.Id));
                    Loaded.Add(new LoadedPlugin(plugin.Id, plugin.Name, plugin.Version, dir));
                    FileLog.Info($"Loaded plugin {plugin.Name} {plugin.Version}");
                }
            }
            catch (Exception ex)
            {
                Failures.Add(new PluginFailure(dir, ex.Message));
                FileLog.Error($"Plugin in '{dir}' failed to load", ex);
            }
        }
    }
}
