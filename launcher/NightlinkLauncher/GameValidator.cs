using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;

namespace Nightlink.Launcher;

/// <summary>
/// Prüft einen Pfad (Spielordner, bin\x64-Ordner oder Exe) und baut daraus ein <see cref="GameInstall"/>.
/// Unabhängig von der Quelle (Store, PC-Suche, manuell).
/// </summary>
public static class GameValidator
{
    public const string ExeName = "Cyberpunk2077.exe";

    public sealed class ValidationException(string message) : Exception(message);

    private const string XboxReason =
        "RED4ext und Cyber Engine Tweaks unterstützen die Xbox-/Microsoft-Store-Version nicht (RED4ext Issue #159). NIGHTLINK funktioniert mit Steam, GOG und Epic.";

    /// <summary>Normalisiert eine Eingabe: Anführungszeichen, Schrägstriche, abschließende Backslashes.</summary>
    public static string Normalize(string raw)
    {
        var p = raw.Trim().Trim('"').Trim().Replace('/', '\\');
        while (p.Length > 3 && p.EndsWith('\\')) p = p[..^1];
        return p;
    }

    /// <summary>Leitet aus Exe-, bin\x64- oder bin-Pfad den Spielordner ab.</summary>
    public static string ToRoot(string path)
    {
        var p = path;
        if (p.EndsWith(ExeName, StringComparison.OrdinalIgnoreCase)) p = System.IO.Path.GetDirectoryName(p) ?? p;
        else if (p.EndsWith("cpLauncher.exe", StringComparison.OrdinalIgnoreCase)) return System.IO.Path.GetDirectoryName(p) ?? p;
        if (p.EndsWith("\\bin\\x64", StringComparison.OrdinalIgnoreCase)) p = p[..^8];
        else if (p.EndsWith("\\bin", StringComparison.OrdinalIgnoreCase)) p = p[..^4];
        return p;
    }

    public static string IdFor(string root)
    {
        var h = SHA1.HashData(Encoding.UTF8.GetBytes(root.ToLowerInvariant()));
        return "inst-" + Convert.ToHexString(h, 0, 6).ToLowerInvariant();
    }

    /// <summary>
    /// Validiert. Wirft <see cref="ValidationException"/> mit verständlicher Meldung, wenn dort kein Spiel ist.
    /// Gibt für gefundene, aber nicht nutzbare Installationen (Xbox, falsche Version) ein Objekt mit Supported=false zurück.
    /// </summary>
    public static GameInstall Validate(string rawPath, string detectedBy, string? storeHint = null)
    {
        var input = Normalize(rawPath);
        if (input.Length == 0) throw new ValidationException("Bitte einen Pfad angeben.");
        if (!(input.Length >= 3 && char.IsLetter(input[0]) && input[1] == ':' && input[2] == '\\') && !input.StartsWith("\\\\"))
            throw new ValidationException("Ungültiger Pfad. Beispiel: D:\\Games\\Cyberpunk 2077");

        var root = ToRoot(input);
        if (!Directory.Exists(root))
            throw new ValidationException($"Der Ordner „{root}“ existiert nicht.");

        var exe = System.IO.Path.Combine(root, "bin", "x64", ExeName);
        var isXboxLayout = File.Exists(System.IO.Path.Combine(root, "cpLauncher.exe"))
                           || root.Contains("\\XboxGames\\", StringComparison.OrdinalIgnoreCase)
                           || root.Contains("\\WindowsApps\\", StringComparison.OrdinalIgnoreCase);

        var checks = new List<Check>
        {
            new("bin\\x64\\" + ExeName, File.Exists(exe)),
            new("archive\\pc\\content", Directory.Exists(System.IO.Path.Combine(root, "archive", "pc", "content"))),
            new("r6", Directory.Exists(System.IO.Path.Combine(root, "r6"))),
            new("engine", Directory.Exists(System.IO.Path.Combine(root, "engine"))),
        };
        var pl = Directory.Exists(System.IO.Path.Combine(root, "archive", "pc", "ep1"))
                 || File.Exists(System.IO.Path.Combine(root, "r6", "cache", "tweakdb_ep1.bin"));

        if (!checks[0].Ok)
        {
            if (isXboxLayout && checks[1].Ok)
            {
                Log.Warn("LAUNCHER", $"Validierung: {root} → Xbox-/MS-Store-Layout (kein {ExeName}), nicht unterstützt");
                return new GameInstall(IdFor(root), "XBOX", root, ReadXboxVersion(root), null, pl, checks, false, XboxReason, detectedBy);
            }
            throw new ValidationException($"In „{root}“ gibt es kein bin\\x64\\{ExeName}. Gib den Spielordner an (der Ordner, in dem bin, archive, r6 und engine liegen).");
        }

        // Version aus den Dateiinformationen der Exe (wie RED4ext: Image.cpp)
        string? ver = null;
        string? productName = null;
        try
        {
            var fvi = FileVersionInfo.GetVersionInfo(exe);
            ver = $"{fvi.FileMajorPart}.{fvi.FileMinorPart}.{fvi.FileBuildPart}.{fvi.FilePrivatePart}";
            productName = fvi.ProductName;
        }
        catch (Exception ex) { Log.Warn("LAUNCHER", $"Version von {exe} nicht lesbar: {ex.Message}"); }

        var store = storeHint ?? GuessStore(root);
        var m = Manifest.Current;
        var patch = ver is null ? null : m.PatchFor(ver);
        bool supported;
        string? reason = null;
        string? note = null;
        Manifest.GameProfile? prof = null;

        if (productName is not null && !productName.Contains("Cyberpunk", StringComparison.OrdinalIgnoreCase))
        {
            supported = false;
            reason = $"Die Exe meldet sich als „{productName}“, nicht als Cyberpunk 2077.";
        }
        else if (checks.Any(c => !c.Ok))
        {
            supported = false;
            reason = "Installation unvollständig. Es fehlt: " + string.Join(", ", checks.Where(c => !c.Ok).Select(c => c.Label)) + ". Bitte Spieldateien im Launcher überprüfen.";
        }
        else if (ver is null)
        {
            supported = false;
            reason = "Die Spielversion konnte nicht gelesen werden.";
        }
        else
        {
            // Kompatibilitätsprofil suchen (exakt oder gleicher Build mit anderer Revision, z. B. Hotfix)
            prof = m.ProfileFor(ver, out var exact);
            if (prof is not null && !exact)
                Log.Warn("LAUNCHER", $"Exe-Revision {ver} nicht exakt im Manifest, gleicher Build wie Profil {prof.Patch} → wird so behandelt");
            if (prof is not null && prof.Status != "planned")
            {
                supported = true;
                patch ??= prof.Patch;
                if (prof.Status == "experimental")
                    note = $"Ältere Spielversion: Kompatibilitätsprofil {prof.Patch} (experimentell) mit älteren Framework-Versionen. Spielen mit Spielern auf anderen Versionen ist im Free Roam möglich.";
            }
            else if (prof is not null)
            {
                supported = false;
                reason = $"Patch {prof.Patch} wird erkannt, das Kompatibilitätsprofil ist aber noch in Arbeit. Es kommt per Manifest-Update ohne neue Exe. Bis dahin: Patch 2.31 oder 2.5 verwenden.";
            }
            else if (ParseVer(ver) < m.NewestKnown)
            {
                supported = false;
                reason = $"Sehr alte oder unbekannte Spielversion{(patch is null ? "" : $" (Patch {patch})")}. Unterstützt werden die Patches mit Profil: {string.Join(", ", m.GameProfiles.Where(g => g.Status != "planned").Select(g => g.Patch))}.";
            }
            else
            {
                supported = false;
                reason = $"Spiel-Update erkannt: {ver} ist noch nicht im Kompatibilitäts-Manifest. RED4ext/CET müssen erst für diesen Patch aktualisiert werden.";
            }
        }

        if (store == "XBOX") { supported = false; reason = XboxReason; }

        Log.Info("LAUNCHER", $"Validierung: {root} → {store}, Version {ver ?? "?"} (Patch {patch ?? "?"}, Profil {prof?.Patch ?? "-"}/{prof?.Status ?? "-"}), PL={pl}, unterstützt={supported}{(reason is null ? "" : " – " + reason)}");
        return new GameInstall(IdFor(root), store, root, ver, patch, pl, checks, supported, reason, detectedBy,
            prof?.Patch, prof?.Status, prof?.ContentLevel ?? 0, note);
    }

    /// <summary>Validierung ohne Exception (für automatische Erkennung): null, wenn dort kein Spiel ist.</summary>
    public static GameInstall? TryValidate(string path, string detectedBy, string? storeHint = null)
    {
        try { return Validate(path, detectedBy, storeHint); }
        catch (ValidationException ex) { Log.Debug("LAUNCHER", $"Kein Spiel in {path}: {ex.Message}"); return null; }
        catch (Exception ex) { Log.Warn("LAUNCHER", $"Prüfung von {path} fehlgeschlagen: {ex.Message}"); return null; }
    }

    private static string GuessStore(string root)
    {
        if (root.Contains("\\steamapps\\", StringComparison.OrdinalIgnoreCase)) return "STEAM";
        if (File.Exists(System.IO.Path.Combine(root, "goggame-1423049311.info")) || Directory.GetFiles(root, "goggame-*.info").Length > 0) return "GOG";
        if (Directory.Exists(System.IO.Path.Combine(root, ".egstore"))) return "EPIC";
        if (root.Contains("\\XboxGames\\", StringComparison.OrdinalIgnoreCase) || root.Contains("\\WindowsApps\\", StringComparison.OrdinalIgnoreCase)) return "XBOX";
        return "OTHER";
    }

    private static string? ReadXboxVersion(string root)
    {
        try
        {
            var launcher = System.IO.Path.Combine(root, "cpLauncher.exe");
            if (!File.Exists(launcher)) return null;
            var f = FileVersionInfo.GetVersionInfo(launcher);
            return $"{f.FileMajorPart}.{f.FileMinorPart}.{f.FileBuildPart}.{f.FilePrivatePart}";
        }
        catch { return null; }
    }

    public static Version ParseVer(string v) => Version.TryParse(v, out var r) ? r : new Version(0, 0);
}
