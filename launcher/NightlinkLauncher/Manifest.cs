using System.Reflection;
using System.Text.Json;

namespace Nightlink.Launcher;

/// <summary>
/// Kompatibilitäts-Manifest (installer/dependencies.json, eingebettet).
/// Enthält unterstützte Spielversionen, bekannte Patch-Nummern und die Mod-Abhängigkeiten.
/// </summary>
public sealed class Manifest
{
    /// <summary>Kompatibilitätsprofil je Spielversion: welche Framework-Versionen zu diesem Patch passen.</summary>
    public sealed record GameProfile(string Patch, List<string> FileVersions, string Status, int ContentLevel, Dictionary<string, string> Dependencies, string? Note);
    public sealed record Dependency(string Id, string Name, string Repo, string Version, string License, List<string> Detect, string? VersionFile, int Order);

    public int ManifestVersion { get; init; }
    public string NightlinkVersion { get; init; } = "";
    public List<GameProfile> GameProfiles { get; init; } = new();
    public Dictionary<string, string> KnownGameVersions { get; init; } = new();
    public List<Dependency> Dependencies { get; init; } = new();

    private static Manifest? _instance;
    public static Manifest Current => _instance ??= Load();

    private static Manifest Load()
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("dependencies.json")
                      ?? throw new InvalidOperationException("Eingebettetes Manifest fehlt");
        var m = JsonSerializer.Deserialize<Manifest>(s, JsonOptions.Default) ?? throw new InvalidOperationException("Manifest leer");
        Log.Info("LAUNCHER", $"Manifest geladen: manifestVersion {m.ManifestVersion}, Profile: {string.Join(", ", m.GameProfiles.Select(p => $"{p.Patch}({p.Status})"))}, {m.Dependencies.Count} Abhängigkeiten");
        return m;
    }

    /// <summary>Anzeigename des Patches zu einer Exe-Dateiversion, z. B. 3.0.88.46235 → 2.5.</summary>
    public string? PatchFor(string fileVersion)
    {
        if (KnownGameVersions.TryGetValue(fileVersion, out var p)) return p;
        return ProfileFor(fileVersion, out _)?.Patch;
    }

    /// <summary>
    /// Profil zu einer Exe-Version: exakter Treffer oder gleicher Build (andere Revision, z. B. Hotfix).
    /// </summary>
    public GameProfile? ProfileFor(string fileVersion, out bool exact)
    {
        exact = false;
        var hit = GameProfiles.FirstOrDefault(g => g.FileVersions.Contains(fileVersion));
        if (hit is not null) { exact = true; return hit; }
        var v = GameValidator.ParseVer(fileVersion);
        return GameProfiles.FirstOrDefault(g => g.FileVersions.Any(f =>
        {
            var pv = GameValidator.ParseVer(f);
            return pv.Major == v.Major && pv.Minor == v.Minor && pv.Build == v.Build;
        }));
    }

    /// <summary>Neuester Patch mit Profil (zum Vergleich „älter/neuer“).</summary>
    public Version NewestKnown => GameProfiles.SelectMany(g => g.FileVersions).Select(GameValidator.ParseVer).DefaultIfEmpty(new Version(0, 0)).Max()!;

    /// <summary>Ziel-Version einer Abhängigkeit für ein Profil (fällt auf den Standard zurück).</summary>
    public string TargetFor(string depId, string? profilePatch)
    {
        var prof = GameProfiles.FirstOrDefault(g => g.Patch == profilePatch);
        if (prof is not null && prof.Dependencies.TryGetValue(depId, out var v)) return v;
        return Dependencies.First(d => d.Id == depId).Version;
    }
}
