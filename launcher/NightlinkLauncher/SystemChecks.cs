using System.Diagnostics;
using Microsoft.Web.WebView2.Core;

namespace Nightlink.Launcher;

/// <summary>Echter Systemcheck für den Boot-Screen.</summary>
public static class SystemChecks
{
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(4) };

    static SystemChecks()
    {
        // Neutraler Client-Name, keine persönlichen Daten
        Http.DefaultRequestHeaders.UserAgent.ParseAdd("NIGHTLINK-Launcher/" + Program.Version + "");
    }

    public static bool SteamRunning()
    {
        try { return Process.GetProcessesByName("steam").Length > 0; } catch { return false; }
    }

    public static async Task<List<SystemCheck>> RunAsync()
    {
        var list = new List<SystemCheck>();
        var steam = SteamRunning();
        list.Add(new("steam", "Steam-Client", steam ? "LÄUFT" : "NICHT GESTARTET · FÜR MULTIPLAYER NÖTIG", steam ? "ok" : "warn"));

        var (_, installs) = await Task.Run(GameDetector.Detect);
        var best = installs.FirstOrDefault(i => i.Supported) ?? installs.FirstOrDefault();
        list.Add(new("game", "Spielinstallation",
            best is null ? "NICHT IN LAUNCHERN · PC-SUCHE STARTET" : installs.Count > 1 ? $"{installs.Count} GEFUNDEN" : "GEFUNDEN",
            best is null ? "warn" : best.Supported ? "ok" : "err"));
        list.Add(new("source", "Quelle",
            installs.Count == 0 ? "—" : string.Join(", ", installs.Select(i => i.Store == "OTHER" ? "SONSTIGE" : i.Store).Distinct()),
            installs.Count == 0 ? "warn" : installs.Any(i => i.Supported) ? "ok" : "err"));
        list.Add(new("version", "Spielversion",
            best?.ExeVersion is null ? "—" : $"{best.ExeVersion} · PATCH {best.Patch ?? "?"}{(best.ProfileStatus == "experimental" ? " · PROFIL EXPERIMENTELL" : "")}",
            best is null ? "warn" : best.Supported ? "ok" : "err"));
        list.Add(new("dlc", "Phantom Liberty", best is null ? "—" : best.PhantomLiberty ? "INSTALLIERT" : "NICHT ERKANNT", "ok"));

        if (best is { Supported: true })
        {
            var mods = ModStatus.Read(best.Path, best.Profile).Deps.Where(d => !d.Own).ToList();
            var ok = mods.Count(d => d.Status == "ok");
            list.Add(new("mods", "Mod-Frameworks", $"{ok}/{mods.Count} AKTUELL" + (ok < mods.Count ? $" · {mods.Count - ok} AKTION NÖTIG" : ""), ok == mods.Count ? "ok" : "warn"));
        }
        else list.Add(new("mods", "Mod-Frameworks", "—", "warn"));

        string wv;
        try { wv = CoreWebView2Environment.GetAvailableBrowserVersionString(); } catch { wv = "?"; }
        var net = await GitHubReachable();
        list.Add(new("runtime", "WebView2 / Netz", $"WEBVIEW2 {wv} · GITHUB {(net ? "ERREICHBAR" : "NICHT ERREICHBAR")}", net ? "ok" : "warn"));

        foreach (var c in list) Log.Info("LAUNCHER", $"Systemcheck {c.Label}: {c.Value} [{c.Status}]");
        return list;
    }

    private static async Task<bool> GitHubReachable()
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Head, "https://api.github.com/");
            using var res = await Http.SendAsync(req);
            return (int)res.StatusCode < 500;
        }
        catch (Exception ex)
        {
            Log.Warn("LAUNCHER", $"GitHub nicht erreichbar: {ex.Message}");
            return false;
        }
    }
}
