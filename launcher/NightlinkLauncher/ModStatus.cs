using System.Diagnostics;

namespace Nightlink.Launcher;

/// <summary>
/// Liest, welche Abhängigkeiten in einer Installation vorhanden sind und in welcher Version.
/// Quelle der Version: Dateiversion der versionFile; fehlt sie (z. B. redscript scc.exe), das NIGHTLINK-Installationsprotokoll,
/// aber nur, wenn die Datei noch dieselbe Prüfsumme hat wie bei der Installation.
/// </summary>
public static class ModStatus
{
    public static ModState Read(string gameRoot, string? profilePatch = null)
    {
        var m = Manifest.Current;
        var state = InstallState.Load(gameRoot);
        var deps = new List<ModDep>();
        foreach (var d in m.Dependencies.OrderBy(d => d.Order))
        {
            var targetVer = m.TargetFor(d.Id, profilePatch);
            var present = d.Detect.Any(rel => Exists(gameRoot, rel));
            state.Deps.TryGetValue(d.Id, out var receipt);
            string? installed = null;
            string status;
            string? note = null;

            // Von NIGHTLINK installiert, aber Dateien fehlen → defekt (Reparieren)
            var missing = receipt?.Files.Count(f => !File.Exists(Path.Combine(gameRoot, f.Path.Replace('/', '\\')))) ?? 0;

            if (!present && receipt is null)
            {
                status = "missing";
            }
            else if (missing > 0)
            {
                status = "broken";
                installed = receipt!.Version;
                note = $"{missing} Datei(en) fehlen. „Reparieren“ lädt sie neu.";
            }
            else
            {
                installed = d.VersionFile is null ? null : ReadVersion(Path.Combine(gameRoot, d.VersionFile.Replace('/', '\\')));
                if (installed is null && receipt is not null && d.VersionFile is not null && SameAsReceipt(gameRoot, d.VersionFile, receipt))
                {
                    installed = receipt.Version;
                    note = "Version laut NIGHTLINK-Installationsprotokoll";
                }
                if (installed is null) { status = "unknown"; note = "Installiert, Version nicht lesbar"; }
                else status = GameValidator.ParseVer(installed) >= GameValidator.ParseVer(targetVer) ? "ok" : "outdated";
            }

            if (status == "ok" && installed is not null && GameValidator.ParseVer(installed) > GameValidator.ParseVer(targetVer) && profilePatch is not null && profilePatch != m.GameProfiles[0].Patch)
                note = $"Neuer als im Profil {profilePatch} vorgesehen. Prüfen, ob diese Version Patch {profilePatch} noch unterstützt.";
            if (receipt is null && present && status != "missing")
                note ??= "Nicht von NIGHTLINK installiert";
            deps.Add(new ModDep(d.Id, d.Name, d.Repo, d.License, installed, targetVer, status, false, note));
        }
        // Eigene Komponente: noch nicht installierbar → "planned" (zählt nicht als offene Aktion)
        deps.Add(new ModDep("nightlink", "NIGHTLINK Core + Menu", "corneliusbergel-maker/NIGHTLINK", "MIT", null, "Phase 3", "planned", true, "Noch in Entwicklung, kommt mit Phase 3"));

        Log.Info("LAUNCHER", $"Mod-Status {gameRoot} (Profil {profilePatch ?? "Standard"}): " + string.Join(", ", deps.Select(x => $"{x.Id}={x.Status}({x.Installed ?? "-"})")));
        return new ModState(deps, Installer.ListBackups(gameRoot), ReadCetOverlayKey(gameRoot), m.Info);
    }

    private static bool SameAsReceipt(string root, string rel, Receipt r)
    {
        var entry = r.Files.FirstOrDefault(f => f.Path.Equals(rel, StringComparison.OrdinalIgnoreCase));
        if (entry is null) return false;
        try { return Installer.HashFile(Path.Combine(root, rel.Replace('/', '\\'))) == entry.Sha256; }
        catch { return false; }
    }

    private static bool Exists(string root, string rel)
    {
        var p = Path.Combine(root, rel.Replace('/', '\\'));
        return rel.EndsWith('/') ? Directory.Exists(p) : File.Exists(p) || Directory.Exists(p);
    }

    /// <summary>Dateiversion als „Major.Minor.Build“ (ohne Revision), null wenn nicht vorhanden/leer.</summary>
    public static string? ReadVersion(string file)
    {
        try
        {
            if (!File.Exists(file)) return null;
            var f = FileVersionInfo.GetVersionInfo(file);
            if (f.FileMajorPart == 0 && f.FileMinorPart == 0 && f.FileBuildPart == 0)
            {
                // Manche Projekte setzen nur die Produktversion
                var pv = f.ProductVersion?.TrimStart('v').Split('+', '-', ' ')[0];
                return string.IsNullOrWhiteSpace(pv) ? null : pv;
            }
            return $"{f.FileMajorPart}.{f.FileMinorPart}.{f.FileBuildPart}";
        }
        catch { return null; }
    }

    /// <summary>Liest die CET-Overlay-Taste aus bindings.json (Anzeige).</summary>
    private static string ReadCetOverlayKey(string root)
    {
        try
        {
            var f = Path.Combine(root, Installer.CetBindings.Replace('/', '\\'));
            if (!File.Exists(f)) return "nicht gesetzt";
            using var doc = System.Text.Json.JsonDocument.Parse(File.ReadAllText(f));
            if (doc.RootElement.TryGetProperty("cet", out var cet) && cet.TryGetProperty("overlay_key", out var k) && k.TryGetUInt64(out var code))
                return KeyName(code);
        }
        catch { /* ignorieren */ }
        return "unbekannt";
    }

    /// <summary>CET-Tastenkombination (4 × 16 Bit, erste Taste oben) als Text, z. B. „Home“ oder „ControlKey + F1“.</summary>
    public static string KeyName(ulong code)
    {
        if (code == 0) return "nicht gesetzt";
        var keys = new List<string>();
        for (var shift = 48; shift >= 0; shift -= 16)
        {
            var vk = (int)((code >> shift) & 0xFFFF);
            if (vk != 0) keys.Add(((Keys)vk).ToString());
        }
        return string.Join(" + ", keys);
    }
}
