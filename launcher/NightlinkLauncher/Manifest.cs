using System.Reflection;
using System.Text.Json;

namespace Nightlink.Launcher;

/// <summary>
/// Kompatibilitäts-Manifest (installer/dependencies.json, eingebettet).
/// Enthält unterstützte Spielversionen, bekannte Patch-Nummern und die Mod-Abhängigkeiten.
/// </summary>
public sealed class Manifest
{
    public sealed record GameVersion(string FileVersion, string Patch, string? Note);
    public sealed record Dependency(string Id, string Name, string Repo, string Version, string License, List<string> Detect, string? VersionFile, int Order);

    public int ManifestVersion { get; init; }
    public string NightlinkVersion { get; init; } = "";
    public List<GameVersion> SupportedGameVersions { get; init; } = new();
    public Dictionary<string, string> KnownGameVersions { get; init; } = new();
    public List<Dependency> Dependencies { get; init; } = new();

    private static Manifest? _instance;
    public static Manifest Current => _instance ??= Load();

    private static Manifest Load()
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("dependencies.json")
                      ?? throw new InvalidOperationException("Eingebettetes Manifest fehlt");
        var m = JsonSerializer.Deserialize<Manifest>(s, JsonOptions.Default) ?? throw new InvalidOperationException("Manifest leer");
        Log.Info("LAUNCHER", $"Manifest geladen: manifestVersion {m.ManifestVersion}, {m.SupportedGameVersions.Count} Spielversion(en), {m.Dependencies.Count} Abhängigkeiten");
        return m;
    }

    /// <summary>Anzeigename des Patches zu einer Exe-Dateiversion, z. B. 3.0.88.46235 → 2.5.</summary>
    public string? PatchFor(string fileVersion)
    {
        if (KnownGameVersions.TryGetValue(fileVersion, out var p)) return p;
        var sup = SupportedGameVersions.FirstOrDefault(v => v.FileVersion == fileVersion);
        return sup?.Patch;
    }
}
