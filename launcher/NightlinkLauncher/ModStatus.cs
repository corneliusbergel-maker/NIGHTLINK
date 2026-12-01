using System.Diagnostics;

namespace Nightlink.Launcher;

/// <summary>
/// Liest, welche Abhängigkeiten in einer Installation vorhanden sind und in welcher Version.
/// In v0.1.0 nur Anzeige; Installieren/Aktualisieren kommt mit v0.2 (Phase 2).
/// </summary>
public static class ModStatus
{
    public static ModState Read(string gameRoot, string? profilePatch = null)
    {
        var deps = new List<ModDep>();
        foreach (var d in Manifest.Current.Dependencies.OrderBy(d => d.Order))
        {
            var present = d.Detect.Any(rel => Exists(gameRoot, rel));
            string? installed = null;
            string status;
            string? note = null;
            if (!present)
            {
                status = "missing";
            }
            else
            {
                installed = d.VersionFile is null ? null : ReadVersion(Path.Combine(gameRoot, d.VersionFile.Replace('/', '\\')));
                if (installed is null) { status = "unknown"; note = "Installiert, Version nicht lesbar"; }
                else
                {
                    var cur = GameValidator.ParseVer(installed);
                    var target = GameValidator.ParseVer(Manifest.Current.TargetFor(d.Id, profilePatch));
                    status = cur >= target ? "ok" : "outdated";
                }
            }
            var targetVer = Manifest.Current.TargetFor(d.Id, profilePatch);
            if (status == "ok" && installed is not null && GameValidator.ParseVer(installed) > GameValidator.ParseVer(targetVer) && profilePatch is not null && profilePatch != Manifest.Current.GameProfiles[0].Patch)
                note = $"Neuer als im Profil {profilePatch} vorgesehen. Prüfen, ob diese Version Patch {profilePatch} noch unterstützt.";
            deps.Add(new ModDep(d.Id, d.Name, d.Repo, d.License, installed, targetVer, status, false, note));
        }
        deps.Add(new ModDep("nightlink", "NIGHTLINK Core + Menu", "corneliusbergel-maker/NIGHTLINK", "MIT", null, "Phase 3", "missing", true, "Noch in Entwicklung"));

        Log.Info("LAUNCHER", $"Mod-Status {gameRoot} (Profil {profilePatch ?? "Standard"}): " + string.Join(", ", deps.Select(x => $"{x.Id}={x.Status}({x.Installed ?? "-"})")));
        return new ModState(deps, ListBackups(), ReadCetOverlayKey(gameRoot));
    }

    private static bool Exists(string root, string rel)
    {
        var p = Path.Combine(root, rel.Replace('/', '\\'));
        return rel.EndsWith('/') ? Directory.Exists(p) : File.Exists(p) || Directory.Exists(p);
    }

    /// <summary>Dateiversion als „Major.Minor.Build“ (ohne Revision), null wenn nicht vorhanden/leer.</summary>
    private static string? ReadVersion(string file)
    {
        try
        {
            if (!File.Exists(file)) return null;
            var f = FileVersionInfo.GetVersionInfo(file);
            if (f.FileMajorPart == 0 && f.FileMinorPart == 0 && f.FileBuildPart == 0)
            {
                // Manche Projekte setzen nur die Produktversion
                var pv = f.ProductVersion?.Split('+', '-', ' ')[0];
                return string.IsNullOrWhiteSpace(pv) ? null : pv;
            }
            return $"{f.FileMajorPart}.{f.FileMinorPart}.{f.FileBuildPart}";
        }
        catch { return null; }
    }

    private static List<Backup> ListBackups()
    {
        var dir = Path.Combine(Log.BaseDir, "backups");
        if (!Directory.Exists(dir)) return new();
        return Directory.GetDirectories(dir).OrderByDescending(d => d).Select(d =>
        {
            var files = Directory.GetFiles(d, "*", SearchOption.AllDirectories);
            return new Backup(Path.GetFileName(d), Directory.GetCreationTime(d).ToString("dd.MM.yyyy HH:mm"), "Backup", files.Length, files.Sum(f => new FileInfo(f).Length));
        }).ToList();
    }

    /// <summary>Liest die CET-Overlay-Taste aus bindings.json (nur Anzeige).</summary>
    private static string ReadCetOverlayKey(string root)
    {
        try
        {
            var f = Path.Combine(root, "bin", "x64", "plugins", "cyber_engine_tweaks", "bindings.json");
            if (!File.Exists(f)) return "nicht gesetzt";
            using var doc = System.Text.Json.JsonDocument.Parse(File.ReadAllText(f));
            if (doc.RootElement.TryGetProperty("cet", out var cet) && cet.TryGetProperty("overlay_key", out var k) && k.TryGetUInt64(out var code))
            {
                var vk = (int)(code >> 48);
                return vk == 0 ? "nicht gesetzt" : ((Keys)vk).ToString();
            }
        }
        catch { /* ignorieren */ }
        return "unbekannt";
    }
}
