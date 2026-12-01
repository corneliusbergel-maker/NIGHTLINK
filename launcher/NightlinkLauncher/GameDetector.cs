using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32;

namespace Nightlink.Launcher;

/// <summary>
/// Stufe 1 der Spielerkennung: bekannte Launcher (Steam, GOG, Epic, Xbox-App, Heroic, Playnite) + Cache der letzten Funde.
/// Stufe 2 (PC-Suche) liegt in <see cref="DriveScanner"/>.
/// </summary>
public static partial class GameDetector
{
    private const string SteamAppId = "1091500";
    private const string GogId = "1423049311";

    public static string CacheFile => Path.Combine(Log.BaseDir, "installs.json");

    public static (List<DetectionSource> Sources, List<GameInstall> Installs) Detect()
    {
        var sources = new List<DetectionSource>();
        var found = new List<GameInstall>();

        void Add(string id, string label, string detail, Func<IEnumerable<GameInstall>> fn)
        {
            try
            {
                var list = fn().ToList();
                foreach (var i in list)
                    if (!found.Any(f => SamePath(f.Path, i.Path))) found.Add(i);
                sources.Add(new DetectionSource(id, label, detail, list.Count > 0 ? "found" : "none", list.Count));
                Log.Info("LAUNCHER", $"Erkennung {label}: {list.Count} Fund(e)");
            }
            catch (Exception ex)
            {
                sources.Add(new DetectionSource(id, label, detail, "none", 0));
                Log.Warn("LAUNCHER", $"Erkennung {label} fehlgeschlagen: {ex.Message}");
            }
        }

        Add("steam", "Steam", "libraryfolders.vdf · AppID 1091500", FromSteam);
        Add("gog", "GOG / Galaxy", "Registry GOG.com\\Games", FromGog);
        Add("epic", "Epic Games", "ProgramData\\Epic\\…\\Manifests\\*.item", FromEpic);
        Add("xbox", "Xbox-App / MS Store", "XboxGames-Ordner + .GamingRoot", FromXbox);
        Add("heroic", "Heroic Launcher", "%APPDATA%\\heroic\\…\\installed.json", FromHeroic);
        // Playnite speichert seine Bibliothek in einer LiteDB-Datenbank, die wir nicht auslesen. Die PC-Suche findet das Spiel trotzdem.
        sources.Add(new DetectionSource("playnite", "Playnite", "Datenbank nicht lesbar → PC-Suche", "skipped", 0));
        Add("cache", "Letzte Funde", "%LOCALAPPDATA%\\NIGHTLINK\\installs.json", FromCache);

        return (sources, found);
    }

    // ---------------------------------------------------------------- Steam
    private static IEnumerable<GameInstall> FromSteam()
    {
        var steamPath = (Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", null) as string)
                        ?? (Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath", null) as string);
        if (string.IsNullOrWhiteSpace(steamPath)) yield break;
        steamPath = steamPath.Replace('/', '\\');
        var libs = new List<string> { steamPath };
        var vdf = Path.Combine(steamPath, "steamapps", "libraryfolders.vdf");
        if (File.Exists(vdf))
        {
            foreach (Match m in VdfPath().Matches(File.ReadAllText(vdf)))
                libs.Add(m.Groups[1].Value.Replace("\\\\", "\\"));
        }
        foreach (var lib in libs.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var acf = Path.Combine(lib, "steamapps", $"appmanifest_{SteamAppId}.acf");
            string dir = "Cyberpunk 2077";
            if (File.Exists(acf))
            {
                var m = VdfInstallDir().Match(File.ReadAllText(acf));
                if (m.Success) dir = m.Groups[1].Value;
            }
            var root = Path.Combine(lib, "steamapps", "common", dir);
            if (!Directory.Exists(root)) continue;
            var inst = GameValidator.TryValidate(root, "Steam · libraryfolders.vdf (AppID 1091500)", "STEAM");
            if (inst is not null) yield return inst;
        }
    }

    // ---------------------------------------------------------------- GOG
    private static IEnumerable<GameInstall> FromGog()
    {
        using var games = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\WOW6432Node\GOG.com\Games");
        if (games is null) yield break;
        foreach (var name in games.GetSubKeyNames())
        {
            using var k = games.OpenSubKey(name);
            var title = k?.GetValue("gameName") as string ?? "";
            if (name != GogId && !title.Contains("Cyberpunk 2077", StringComparison.OrdinalIgnoreCase)) continue;
            var path = k?.GetValue("path") as string;
            if (string.IsNullOrWhiteSpace(path)) continue;
            var inst = GameValidator.TryValidate(path, "GOG Galaxy · Registry", "GOG");
            if (inst is not null) yield return inst;
        }
    }

    // ---------------------------------------------------------------- Epic
    private static IEnumerable<GameInstall> FromEpic()
    {
        var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Epic", "EpicGamesLauncher", "Data", "Manifests");
        if (!Directory.Exists(dir)) yield break;
        foreach (var file in Directory.EnumerateFiles(dir, "*.item"))
        {
            string? loc = null;
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(file));
                var r = doc.RootElement;
                var name = r.TryGetProperty("DisplayName", out var dn) ? dn.GetString() ?? "" : "";
                if (!name.Contains("Cyberpunk 2077", StringComparison.OrdinalIgnoreCase)) continue;
                loc = r.TryGetProperty("InstallLocation", out var il) ? il.GetString() : null;
            }
            catch (Exception ex) { Log.Debug("LAUNCHER", $"Epic-Manifest {Path.GetFileName(file)} nicht lesbar: {ex.Message}"); }
            if (string.IsNullOrWhiteSpace(loc)) continue;
            var inst = GameValidator.TryValidate(loc, "Epic Games · Manifest", "EPIC");
            if (inst is not null) yield return inst;
        }
    }

    // ---------------------------------------------------------------- Xbox-App
    private static IEnumerable<GameInstall> FromXbox()
    {
        foreach (var d in DriveInfo.GetDrives().Where(d => d.DriveType == DriveType.Fixed && d.IsReady))
        {
            var roots = new List<string> { Path.Combine(d.RootDirectory.FullName, "XboxGames") };
            var custom = ReadGamingRoot(d.RootDirectory.FullName);
            if (custom is not null) roots.Add(Path.Combine(d.RootDirectory.FullName, custom));
            foreach (var xr in roots.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                if (!Directory.Exists(xr)) continue;
                foreach (var gameDir in SafeDirs(xr).Where(g => Path.GetFileName(g).Contains("Cyberpunk", StringComparison.OrdinalIgnoreCase)))
                {
                    var content = Path.Combine(gameDir, "Content");
                    var inst = GameValidator.TryValidate(Directory.Exists(content) ? content : gameDir, "Xbox-App · XboxGames-Ordner", "XBOX");
                    if (inst is not null) yield return inst;
                }
            }
        }
    }

    /// <summary>Die Datei .GamingRoot (Laufwerkswurzel) enthält den von der Xbox-App gewählten Spieleordner als UTF-16-Text.</summary>
    private static string? ReadGamingRoot(string driveRoot)
    {
        try
        {
            var f = Path.Combine(driveRoot, ".GamingRoot");
            if (!File.Exists(f)) return null;
            var b = File.ReadAllBytes(f);
            if (b.Length <= 8) return null;
            var s = System.Text.Encoding.Unicode.GetString(b, 8, b.Length - 8).TrimEnd('\0');
            var cut = s.IndexOf('\0');
            if (cut >= 0) s = s[..cut];
            return string.IsNullOrWhiteSpace(s) ? null : s.TrimStart('\\');
        }
        catch { return null; }
    }

    // ---------------------------------------------------------------- Heroic (GOG/Epic über Heroic)
    private static IEnumerable<GameInstall> FromHeroic()
    {
        var baseDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "heroic");
        var files = new[]
        {
            Path.Combine(baseDir, "gog_store", "installed.json"),
            Path.Combine(baseDir, "legendaryConfig", "legendary", "installed.json"),
        };
        foreach (var f in files.Where(File.Exists))
        {
            string text;
            try { text = File.ReadAllText(f); } catch { continue; }
            foreach (Match m in JsonInstallPath().Matches(text))
            {
                var p = Regex.Unescape(m.Groups[1].Value);
                if (!p.Contains("Cyberpunk", StringComparison.OrdinalIgnoreCase)) continue;
                var inst = GameValidator.TryValidate(p, "Heroic Launcher · installed.json");
                if (inst is not null) yield return inst;
            }
        }
    }

    // ---------------------------------------------------------------- Cache
    private static IEnumerable<GameInstall> FromCache()
    {
        if (!File.Exists(CacheFile)) yield break;
        List<string>? paths = null;
        try { paths = JsonSerializer.Deserialize<List<string>>(File.ReadAllText(CacheFile)); }
        catch (Exception ex) { Log.Warn("LAUNCHER", $"Cache unlesbar, wird ignoriert: {ex.Message}"); }
        foreach (var p in paths ?? new())
        {
            var inst = GameValidator.TryValidate(p, "Letzter Fund (Cache)");
            if (inst is not null) yield return inst;
        }
    }

    /// <summary>Merkt sich einen Fund für den nächsten Start (nur Pfade, keine weiteren Daten).</summary>
    public static void Remember(string path)
    {
        try
        {
            var list = File.Exists(CacheFile) ? JsonSerializer.Deserialize<List<string>>(File.ReadAllText(CacheFile)) ?? new() : new List<string>();
            if (list.Any(p => SamePath(p, path))) return;
            list.Add(path);
            Directory.CreateDirectory(Log.BaseDir);
            File.WriteAllText(CacheFile, JsonSerializer.Serialize(list));
        }
        catch (Exception ex) { Log.Warn("LAUNCHER", $"Cache nicht speicherbar: {ex.Message}"); }
    }

    public static bool SamePath(string a, string b) =>
        string.Equals(a.TrimEnd('\\'), b.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);

    private static IEnumerable<string> SafeDirs(string dir)
    {
        try { return Directory.GetDirectories(dir); } catch { return Array.Empty<string>(); }
    }

    [GeneratedRegex("\"path\"\\s+\"([^\"]+)\"", RegexOptions.IgnoreCase)]
    private static partial Regex VdfPath();
    [GeneratedRegex("\"installdir\"\\s+\"([^\"]+)\"", RegexOptions.IgnoreCase)]
    private static partial Regex VdfInstallDir();
    [GeneratedRegex("\"install_path\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"", RegexOptions.IgnoreCase)]
    private static partial Regex JsonInstallPath();
}
