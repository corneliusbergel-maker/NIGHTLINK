using System.Diagnostics;
using System.Text.RegularExpressions;

namespace Nightlink.Launcher;

/// <summary>
/// Startet Cyberpunk 2077 (Solo, mit installierten Mod-Frameworks).
/// Steam: steam://rungameid/1091500 (Steam-Startoptionen gelten). GOG/Epic/sonstige: bin\x64\Cyberpunk2077.exe direkt.
/// Multiplayer-Start (netbridge + Lobby) kommt mit Phase 4.
/// </summary>
public static class GameLauncher
{
    public const int SteamAppId = 1091500;
    private static readonly Regex SafeArgs = new(@"^[A-Za-z0-9_\-=.: ]*$");
    private static int _watching;

    public static async Task LaunchAsync(string root, string store, string args, Action<int, LaunchStep, string> step, Action onExit, CancellationToken ct = default)
    {
        // 1. Prüfen
        var check = new LaunchStep("check", "Prüfen", "Spielordner und Mod-Frameworks");
        step(0, check, "run");
        var exe = Path.Combine(root, "bin", "x64", GameValidator.ExeName);
        try
        {
            if (!File.Exists(exe)) throw new InstallerException($"Spiel nicht gefunden: {exe}");
            if (Installer.GameRunning()) throw new InstallerException("Cyberpunk 2077 läuft bereits.");
            var inst = GameValidator.Validate(root, "Start");
            if (!inst.Supported) throw new InstallerException(inst.Reason ?? "Diese Installation wird nicht unterstützt.");
            var mods = ModStatus.Read(root, inst.Profile).Deps.Where(d => !d.Own).ToList();
            var notOk = mods.Where(d => d.Status != "ok").Select(d => d.Name).ToList();
            if (notOk.Count > 0) throw new InstallerException($"Erst unter „Mods“ installieren bzw. reparieren: {string.Join(", ", notOk)}");
            args = (args ?? "").Trim();
            if (!SafeArgs.IsMatch(args)) throw new InstallerException("Die Startoptionen enthalten ungültige Zeichen (erlaubt: Buchstaben, Ziffern, - _ = . :).");
            step(0, check with { Detail = $"Patch {inst.Patch} · {mods.Count}/{mods.Count} Frameworks aktuell" }, "ok");
        }
        catch { step(0, check, "err"); throw; }

        // 2. Starten
        var viaSteam = store == "STEAM";
        var start = new LaunchStep("start", "Spiel starten", viaSteam ? $"steam://rungameid/{SteamAppId}" : $"Cyberpunk2077.exe {args}".Trim());
        step(1, start, "run");
        try
        {
            if (viaSteam)
            {
                if (!SystemChecks.SteamRunning()) Log.Warn("LAUNCHER", "Steam läuft nicht, Steam wird beim Start mit geöffnet");
                if (args.Length > 0) Log.Info("LAUNCHER", $"Startoptionen „{args}“ gelten bei Steam nicht automatisch. Bei Bedarf in Steam unter Eigenschaften → Startoptionen eintragen.");
                Process.Start(new ProcessStartInfo($"steam://rungameid/{SteamAppId}") { UseShellExecute = true });
            }
            else
            {
                Process.Start(new ProcessStartInfo(exe, args) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(exe)! });
            }
            Log.Info("LAUNCHER", $"Spielstart ({store}): {start.Detail}");
            step(1, start, "ok");
        }
        catch (Exception ex)
        {
            step(1, start, "err");
            throw new InstallerException($"Spiel konnte nicht gestartet werden: {ex.Message}");
        }

        // 3. Auf den Spielprozess warten (ein CD-PROJEKT-Launcherfenster kann dazwischen kommen)
        var wait = new LaunchStep("wait", "Auf Spiel warten", "Prozess Cyberpunk2077.exe");
        step(2, wait, "run");
        var until = DateTime.UtcNow.AddMinutes(3);
        Process? proc = null;
        while (DateTime.UtcNow < until)
        {
            ct.ThrowIfCancellationRequested();
            proc = Process.GetProcessesByName("Cyberpunk2077").FirstOrDefault();
            if (proc is not null) break;
            await Task.Delay(500, ct);
        }
        if (proc is null)
        {
            step(2, wait, "err");
            throw new InstallerException("Das Spiel wurde nach 3 Minuten nicht erkannt. Falls ein Launcher-Fenster offen ist, dort auf „Spielen“ klicken.");
        }
        Log.Info("LAUNCHER", $"Spiel läuft (PID {proc.Id})");
        step(2, wait with { Detail = $"läuft · PID {proc.Id}" }, "ok");

        // Im Hintergrund auf das Spielende warten
        if (Interlocked.Exchange(ref _watching, 1) == 0)
        {
            _ = Task.Run(async () =>
            {
                try { await proc.WaitForExitAsync(); Log.Info("LAUNCHER", $"Spiel beendet (Exitcode {SafeExit(proc)})"); }
                catch (Exception ex) { Log.Warn("LAUNCHER", $"Spielende nicht verfolgbar: {ex.Message}"); }
                finally { Interlocked.Exchange(ref _watching, 0); onExit(); }
            });
        }
    }

    private static string SafeExit(Process p)
    {
        try { return p.ExitCode.ToString(); } catch { return "?"; }
    }
}
