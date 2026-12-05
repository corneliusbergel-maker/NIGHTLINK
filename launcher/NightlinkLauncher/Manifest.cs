using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Nightlink.Launcher;

/// <summary>
/// Kompatibilitäts-Manifest (installer/dependencies.json).
/// Enthält unterstützte Spielversionen, bekannte Patch-Nummern und die Mod-Abhängigkeiten.
/// Quellen, höchste <see cref="Revision"/> gewinnt: eingebettet (in der Exe) → Cache (%LOCALAPPDATA%\NIGHTLINK\dependencies.json) → GitHub (Manifest-Update).
/// </summary>
public sealed class Manifest
{
    /// <summary>Kompatibilitätsprofil je Spielversion: welche Framework-Versionen zu diesem Patch passen.</summary>
    public sealed record GameProfile(string Patch, List<string> FileVersions, string Status, int ContentLevel, Dictionary<string, string> Dependencies, string? Note);

    /// <summary>Eine Abhängigkeit (Framework-Mod) mit Release-Quelle und Prüfsummen je Version.</summary>
    public sealed record Dependency(
        string Id, string Name, string Repo, string Version, string License,
        List<string> Detect, string? VersionFile, int Order,
        string AssetPattern, string? TagPrefix = "v",
        Dictionary<string, string>? Sha256 = null,
        List<string>? Cleanup = null);

    /// <summary>Format-Version. Der Launcher versteht nur diese.</summary>
    public const int SupportedFormat = 2;
    /// <summary>Quelle für das Manifest-Update (Standard-Branch des Repos).</summary>
    public const string RemoteUrl = "https://raw.githubusercontent.com/corneliusbergel-maker/NIGHTLINK/HEAD/installer/dependencies.json";

    public int ManifestVersion { get; init; }
    public int Revision { get; init; }
    public string? Updated { get; init; }
    public string NightlinkVersion { get; init; } = "";
    public List<GameProfile> GameProfiles { get; init; } = new();
    public Dictionary<string, string> KnownGameVersions { get; init; } = new();
    public List<Dependency> Dependencies { get; init; } = new();

    /// <summary>Woher die aktive Fassung stammt: eingebettet | cache | github.</summary>
    public string Source { get; private set; } = "eingebettet";

    private static Manifest? _instance;
    private static readonly object Sync = new();
    public static Manifest Current { get { lock (Sync) return _instance ??= LoadLocal(); } }

    private static string CacheFile => Path.Combine(Log.BaseDir, "dependencies.json");

    /// <summary>Kurzinfo für die Oberfläche, z. B. „MANIFEST v2 · REV 3 · STAND 2026-12-05 · EINGEBETTET“.</summary>
    public string Info => $"MANIFEST v{ManifestVersion} · REV {Revision} · STAND {Updated ?? "?"} · {Source.ToUpperInvariant()}";

    private static Manifest LoadLocal()
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("dependencies.json")
                      ?? throw new InvalidOperationException("Eingebettetes Manifest fehlt");
        var m = Parse(new StreamReader(s).ReadToEnd(), "eingebettet") ?? throw new InvalidOperationException("Eingebettetes Manifest ungültig");

        // Cache aus einem früheren Manifest-Update nur nehmen, wenn er neuer ist als die eingebettete Fassung
        try
        {
            if (File.Exists(CacheFile))
            {
                var c = Parse(File.ReadAllText(CacheFile), "cache");
                if (c is not null && c.Revision > m.Revision) m = c;
            }
        }
        catch (Exception ex) { Log.Warn("LAUNCHER", $"Manifest-Cache nicht lesbar: {ex.Message}"); }

        Log.Info("LAUNCHER", $"Manifest geladen ({m.Source}): manifestVersion {m.ManifestVersion}, Revision {m.Revision}, Profile: {string.Join(", ", m.GameProfiles.Select(p => $"{p.Patch}({p.Status})"))}, {m.Dependencies.Count} Abhängigkeiten");
        return m;
    }

    /// <summary>Parst und prüft ein Manifest. Gibt null zurück, wenn es nicht nutzbar ist (falsches Format, kaputte Felder).</summary>
    private static Manifest? Parse(string json, string source)
    {
        Manifest? m;
        try { m = JsonSerializer.Deserialize<Manifest>(json, JsonOptions.Default); }
        catch (Exception ex) { Log.Warn("LAUNCHER", $"Manifest ({source}) nicht lesbar: {ex.Message}"); return null; }
        if (m is null) return null;
        if (m.ManifestVersion != SupportedFormat) { Log.Warn("LAUNCHER", $"Manifest ({source}) hat Format {m.ManifestVersion}, erwartet {SupportedFormat}"); return null; }
        if (m.Dependencies.Count == 0 || m.GameProfiles.Count == 0) { Log.Warn("LAUNCHER", $"Manifest ({source}) ist unvollständig"); return null; }
        foreach (var d in m.Dependencies)
        {
            // Nur GitHub-Repos der Form owner/name, gültige Regex, keine Pfad-Tricks in den Erkennungspfaden
            if (!Regex.IsMatch(d.Repo, @"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$")) { Log.Warn("LAUNCHER", $"Manifest ({source}): ungültiges Repo {d.Repo}"); return null; }
            try { _ = new Regex(d.AssetPattern); } catch { Log.Warn("LAUNCHER", $"Manifest ({source}): ungültiges assetPattern bei {d.Id}"); return null; }
            if (d.Detect.Concat(d.Cleanup ?? new()).Any(p => p.Contains("..") || Path.IsPathRooted(p))) { Log.Warn("LAUNCHER", $"Manifest ({source}): ungültiger Pfad bei {d.Id}"); return null; }
        }
        m.Source = source;
        return m;
    }

    /// <summary>
    /// Manifest-Update: lädt die aktuelle Fassung aus dem GitHub-Repo. Ist sie gültig und neuer (höhere Revision),
    /// wird sie aktiv und als Cache gespeichert. Bei Fehlern bleibt die bisherige Fassung aktiv.
    /// </summary>
    public static async Task<bool> RefreshAsync()
    {
        try
        {
            using var res = await Net.Http.GetAsync(RemoteUrl, new CancellationTokenSource(TimeSpan.FromSeconds(8)).Token);
            if (!res.IsSuccessStatusCode) { Log.Warn("LAUNCHER", $"Manifest-Update: HTTP {(int)res.StatusCode}"); return false; }
            var json = await res.Content.ReadAsStringAsync();
            var m = Parse(json, "github");
            if (m is null) return false;
            var cur = Current;
            if (m.Revision <= cur.Revision)
            {
                Log.Info("LAUNCHER", $"Manifest-Update: GitHub-Fassung Revision {m.Revision}, aktiv ist Revision {cur.Revision} ({cur.Source}) → nichts zu tun");
                return false;
            }
            Directory.CreateDirectory(Log.BaseDir);
            File.WriteAllText(CacheFile, json);
            lock (Sync) _instance = m;
            Log.Info("LAUNCHER", $"Manifest-Update: Revision {cur.Revision} → {m.Revision} von GitHub übernommen");
            return true;
        }
        catch (Exception ex)
        {
            Log.Warn("LAUNCHER", $"Manifest-Update fehlgeschlagen: {ex.Message}");
            return false;
        }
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

/// <summary>Gemeinsamer HTTP-Client für GitHub (API, Release-Downloads, Manifest). Neutraler Client-Name, keine persönlichen Daten.</summary>
public static class Net
{
    public static readonly HttpClient Http = Create();

    private static HttpClient Create()
    {
        var c = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        c.DefaultRequestHeaders.UserAgent.ParseAdd($"NIGHTLINK-Launcher/{Program.Version}");
        return c;
    }
}
