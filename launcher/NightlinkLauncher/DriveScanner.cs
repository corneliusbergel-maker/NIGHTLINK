using System.Diagnostics;
using System.Runtime.InteropServices;

namespace Nightlink.Launcher;

/// <summary>
/// Stufe 2 der Spielerkennung: durchsucht alle Laufwerke nach bin\x64\Cyberpunk2077.exe (und Xbox-Layout).
/// Siehe docs/ARCHITECTURE.md §3.1a.
/// - läuft in einem eigenen Thread mit niedriger CPU- und I/O-Priorität
/// - überspringt System-, Papierkorb- und geschützte Ordner sowie Junctions/Symlinks (keine Endlosschleifen)
/// - meldet jeden Fund sofort (onFound), Fortschritt höchstens alle 150 ms
/// </summary>
public sealed class DriveScanner
{
    public sealed record Options(bool IncludeRemovable, bool IncludeNetwork);

    private static readonly HashSet<string> SkipNames = new(StringComparer.OrdinalIgnoreCase)
    {
        "$Recycle.Bin", "System Volume Information", "$WinREAgent", "$SysReset", "$Windows.~BT", "$Windows.~WS",
        "Recovery", "PerfLogs", "WindowsApps", "node_modules", ".git", "Config.Msi", "MSOCache",
    };

    private static readonly EnumerationOptions DirOptions = new()
    {
        IgnoreInaccessible = true,
        RecurseSubdirectories = false,
        ReturnSpecialDirectories = false,
        AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.Offline,
    };

    public List<GameInstall> Run(Options opt, Action<ScanProgress> onProgress, Action<GameInstall> onFound, CancellationToken ct)
    {
        TryEnterBackgroundMode();
        var sw = Stopwatch.StartNew();
        var drives = new List<(DriveInfo Info, string Type, bool Active)>();
        foreach (var d in DriveInfo.GetDrives())
        {
            try
            {
                if (!d.IsReady) continue;
                var type = d.DriveType switch { DriveType.Fixed => "fixed", DriveType.Removable => "removable", DriveType.Network => "network", _ => "" };
                if (type == "") continue; // CD-ROM, RAM-Disk usw.
                var active = type == "fixed" || (type == "removable" && opt.IncludeRemovable) || (type == "network" && opt.IncludeNetwork);
                drives.Add((d, type, active));
            }
            catch { /* Laufwerk nicht lesbar */ }
        }
        var state = drives.Select(d => new ScanDrive(d.Info.Name.TrimEnd('\\'), Label(d.Info), d.Type, d.Active ? "pending" : "skipped")).ToList();
        Log.Info("LAUNCHER", $"PC-Suche gestartet: {string.Join(" ", state.Where(s => s.State == "pending").Select(s => s.Letter))} " +
                             $"(übersprungen: {string.Join(" ", state.Where(s => s.State == "skipped").Select(s => s.Letter)).IfEmpty("—")})");

        var found = new List<GameInstall>();
        var foundRoots = new List<string>();
        long scanned = 0;
        var lastReport = Stopwatch.StartNew();
        var activeIdx = drives.Select((d, i) => (d, i)).Where(x => x.d.Active).Select(x => x.i).ToList();

        for (var n = 0; n < activeIdx.Count; n++)
        {
            ct.ThrowIfCancellationRequested();
            var di = activeIdx[n];
            var drive = drives[di].Info;
            var letter = state[di].Letter;
            state[di] = state[di] with { State = "scanning" };
            var root = drive.RootDirectory.FullName;

            List<string> top;
            try { top = Directory.EnumerateDirectories(root, "*", DirOptions).Where(p => !ShouldSkip(p, root)).ToList(); }
            catch (Exception ex) { Log.Warn("LAUNCHER", $"PC-Suche: {letter} nicht lesbar: {ex.Message}"); top = new(); }

            // Auch direkt auf der Laufwerkswurzel prüfen (z. B. E:\bin\x64\Cyberpunk2077.exe)
            CheckCandidate(root);

            for (var t = 0; t < top.Count; t++)
            {
                var stack = new Stack<string>();
                stack.Push(top[t]);
                while (stack.Count > 0)
                {
                    ct.ThrowIfCancellationRequested();
                    var dir = stack.Pop();
                    scanned++;
                    if (foundRoots.Any(r => dir.StartsWith(r + "\\", StringComparison.OrdinalIgnoreCase))) continue; // Spielordner nicht weiter durchsuchen
                    CheckCandidate(dir);

                    IEnumerable<string> subs;
                    try { subs = Directory.EnumerateDirectories(dir, "*", DirOptions); }
                    catch { continue; }
                    try
                    {
                        foreach (var s in subs)
                            if (!ShouldSkip(s, root)) stack.Push(s);
                    }
                    catch { /* Ordner während der Suche verschwunden o. Ä. */ }

                    if (lastReport.ElapsedMilliseconds >= 150)
                    {
                        lastReport.Restart();
                        var pct = (n + (t + 0.5) / Math.Max(1, top.Count)) / activeIdx.Count * 100.0;
                        onProgress(new ScanProgress(letter, Shorten(dir), scanned, found.Count, Math.Min(99.5, pct), state.ToList()));
                    }
                }
            }
            state[di] = state[di] with { State = "done" };
            Log.Info("LAUNCHER", $"PC-Suche: {letter} fertig ({scanned} Ordner bisher, {sw.Elapsed.TotalSeconds:F0} s)");
        }

        onProgress(new ScanProgress("", "Fertig.", scanned, found.Count, 100, state.ToList()));
        Log.Info("LAUNCHER", $"PC-Suche beendet: {scanned} Ordner, {found.Count} Fund(e), {sw.Elapsed.TotalSeconds:F1} s");
        return found;

        void CheckCandidate(string dir)
        {
            var name = Path.GetFileName(dir.TrimEnd('\\'));
            GameInstall? inst = null;
            if (name.Equals("bin", StringComparison.OrdinalIgnoreCase))
            {
                if (File.Exists(Path.Combine(dir, "x64", GameValidator.ExeName)))
                    inst = GameValidator.TryValidate(Path.GetDirectoryName(dir)!, $"PC-Suche (Laufwerk {Path.GetPathRoot(dir)?.TrimEnd('\\')})");
            }
            else if (name.Equals("Content", StringComparison.OrdinalIgnoreCase) && File.Exists(Path.Combine(dir, "cpLauncher.exe")))
            {
                inst = GameValidator.TryValidate(dir, $"PC-Suche (Laufwerk {Path.GetPathRoot(dir)?.TrimEnd('\\')})", "XBOX");
            }
            else if (dir.Length <= 3 && File.Exists(Path.Combine(dir, "bin", "x64", GameValidator.ExeName)))
            {
                inst = GameValidator.TryValidate(dir, "PC-Suche (Laufwerkswurzel)");
            }
            if (inst is null || found.Any(f => GameDetector.SamePath(f.Path, inst.Path))) return;
            found.Add(inst);
            foundRoots.Add(inst.Path.TrimEnd('\\'));
            Log.Info("LAUNCHER", $"PC-Suche: Fund {inst.Path} ({inst.ExeVersion ?? "?"}, unterstützt={inst.Supported})");
            onFound(inst);
        }
    }

    private static bool ShouldSkip(string path, string driveRoot)
    {
        var name = Path.GetFileName(path);
        if (SkipNames.Contains(name)) return true;
        var rel = path.Length > driveRoot.Length ? path[driveRoot.Length..] : "";
        return rel.Equals("Windows", StringComparison.OrdinalIgnoreCase)
               || rel.Equals("ProgramData\\Microsoft", StringComparison.OrdinalIgnoreCase)
               || path.EndsWith("\\AppData\\Local\\Temp", StringComparison.OrdinalIgnoreCase)
               || path.EndsWith("\\AppData\\Local\\Microsoft", StringComparison.OrdinalIgnoreCase)
               || path.EndsWith("\\AppData\\Local\\Packages", StringComparison.OrdinalIgnoreCase);
    }

    private static string Label(DriveInfo d)
    {
        try { return string.IsNullOrWhiteSpace(d.VolumeLabel) ? d.DriveType.ToString() : d.VolumeLabel; }
        catch { return d.DriveType.ToString(); }
    }

    private static string Shorten(string p) => p.Length <= 90 ? p : p[..40] + "…" + p[^45..];

    // ---------- Niedrige I/O-Priorität für diesen Thread ----------
    [DllImport("kernel32.dll")] private static extern IntPtr GetCurrentThread();
    [DllImport("kernel32.dll")] private static extern bool SetThreadPriority(IntPtr hThread, int nPriority);
    private const int THREAD_MODE_BACKGROUND_BEGIN = 0x00010000;

    private static void TryEnterBackgroundMode()
    {
        try { SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_BEGIN); }
        catch { /* nicht kritisch */ }
    }
}

internal static class StringExt
{
    public static string IfEmpty(this string s, string alt) => string.IsNullOrEmpty(s) ? alt : s;
}
