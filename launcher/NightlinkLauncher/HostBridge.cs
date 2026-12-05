using System.IO.Compression;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;

namespace Nightlink.Launcher;

/// <summary>
/// RPC zwischen Oberfläche (launcher/ui/src/hostbridge.ts) und C#.
/// Nachrichten: {type:"call", id, method, params} → {type:"result", id, ok, result|error}; Ereignisse: {type:"event", event, data}.
/// </summary>
public sealed class HostBridge
{
    private readonly MainForm _form;
    private readonly CoreWebView2 _web;
    private CancellationTokenSource? _scanCts;

    public HostBridge(MainForm form, CoreWebView2 web)
    {
        _form = form;
        _web = web;
        _web.WebMessageReceived += OnMessage;
        Log.Sink = l => Emit("log", new { ts = l.Ts, level = l.Level, src = l.Src, msg = l.Msg });
    }

    // ---------------------------------------------------------------- Senden (immer im UI-Thread)
    private void Post(object payload)
    {
        var json = JsonSerializer.Serialize(payload, JsonOptions.Default);
        if (_form.IsDisposed) return;
        if (_form.InvokeRequired) _form.BeginInvoke(() => SafePost(json));
        else SafePost(json);
    }
    private void SafePost(string json)
    {
        try { _web.PostWebMessageAsJson(json); } catch { /* Fenster wird gerade geschlossen */ }
    }
    public void Emit(string evt, object data) => Post(new { type = "event", @event = evt, data });

    // ---------------------------------------------------------------- Empfangen
    private void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        JsonNode? msg;
        try { msg = JsonNode.Parse(e.WebMessageAsJson); } catch { return; }
        if (msg?["type"]?.GetValue<string>() != "call") return;
        var id = msg["id"]?.GetValue<int>() ?? 0;
        var method = msg["method"]?.GetValue<string>() ?? "";
        var p = msg["params"] as JsonObject ?? new JsonObject();

        // Per Drag & Drop übergebene Dateien (postMessageWithAdditionalObjects) liefern den echten Pfad
        string? droppedPath = null;
        if (e.AdditionalObjects is { Count: > 0 } && e.AdditionalObjects[0] is CoreWebView2File f) droppedPath = f.Path;

        _ = HandleAsync(id, method, p, droppedPath);
    }

    private async Task HandleAsync(int id, string method, JsonObject p, string? droppedPath)
    {
        try
        {
            var result = await Dispatch(method, p, droppedPath);
            Post(new { type = "result", id, ok = true, result });
        }
        catch (GameValidator.ValidationException vex)
        {
            Post(new { type = "result", id, ok = false, error = vex.Message });
        }
        catch (InstallerException iex)
        {
            Log.Warn("INSTALLER", $"{method}: {iex.Message}");
            Post(new { type = "result", id, ok = false, error = iex.Message });
        }
        catch (OperationCanceledException)
        {
            Post(new { type = "result", id, ok = false, error = "Abgebrochen", cancelled = true });
        }
        catch (Exception ex)
        {
            Log.Error("LAUNCHER", $"RPC {method} fehlgeschlagen", ex);
            Post(new { type = "result", id, ok = false, error = ex.Message });
        }
    }

    private async Task<object?> Dispatch(string method, JsonObject p, string? droppedPath)
    {
        switch (method)
        {
            case "app.info":
                return new
                {
                    version = Program.Version,
                    steamOnline = SystemChecks.SteamRunning(),
                    nativeDrag = _form.NativeDrag,
                    logs = Log.Snapshot().Select(l => new { ts = l.Ts, level = l.Level, src = l.Src, msg = l.Msg }),
                };

            case "sys.checks":
                return await SystemChecks.RunAsync();

            case "game.detect":
            {
                var (sources, installs) = await Task.Run(GameDetector.Detect);
                return new { sources, installs };
            }

            case "game.scan.start":
            {
                _scanCts?.Cancel();
                var cts = _scanCts = new CancellationTokenSource();
                var opt = new DriveScanner.Options(p["includeRemovable"]?.GetValue<bool>() ?? true, p["includeNetwork"]?.GetValue<bool>() ?? false);
                var tcs = new TaskCompletionSource<List<GameInstall>>();
                var thread = new Thread(() =>
                {
                    try
                    {
                        var res = new DriveScanner().Run(opt,
                            prog => Emit("scan.progress", prog),
                            inst => { GameDetector.Remember(inst.Path); Emit("scan.found", inst); },
                            cts.Token);
                        tcs.TrySetResult(res);
                    }
                    catch (OperationCanceledException) { Log.Warn("LAUNCHER", "PC-Suche abgebrochen"); tcs.TrySetCanceled(); }
                    catch (Exception ex) { Log.Error("LAUNCHER", "PC-Suche fehlgeschlagen", ex); tcs.TrySetException(ex); }
                })
                { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "NIGHTLINK-PC-Suche" };
                thread.Start();
                return await tcs.Task;
            }

            case "game.scan.cancel":
                _scanCts?.Cancel();
                return null;

            case "game.pickFolder":
            {
                // Dialog im UI-Thread öffnen (.NET 8: BeginInvoke + TaskCompletionSource)
                var tcsDlg = new TaskCompletionSource<string?>();
                _form.BeginInvoke(() =>
                {
                    try
                    {
                        using var dlg = new FolderBrowserDialog { Description = "Ordner von Cyberpunk 2077 wählen", UseDescriptionForTitle = true, ShowNewFolderButton = false };
                        tcsDlg.TrySetResult(dlg.ShowDialog(_form) == DialogResult.OK ? dlg.SelectedPath : null);
                    }
                    catch (Exception ex) { tcsDlg.TrySetException(ex); }
                });
                var path = await tcsDlg.Task;
                if (path is null) return null;
                var inst = GameValidator.Validate(path, "Ordnerauswahl");
                GameDetector.Remember(inst.Path);
                return inst;
            }

            case "game.validatePath":
            {
                var inst = await Task.Run(() => GameValidator.Validate(p["path"]?.GetValue<string>() ?? "", "Manuell eingegeben"));
                GameDetector.Remember(inst.Path);
                return inst;
            }

            case "game.validateDropped":
            {
                if (droppedPath is null) throw new GameValidator.ValidationException("Keine Datei erhalten. Bitte die Cyberpunk2077.exe aus bin\\x64 ziehen.");
                if (!Path.GetFileName(droppedPath).Equals(GameValidator.ExeName, StringComparison.OrdinalIgnoreCase)
                    && !Directory.Exists(droppedPath))
                    throw new GameValidator.ValidationException($"„{Path.GetFileName(droppedPath)}“ ist nicht Cyberpunk2077.exe");
                var inst = await Task.Run(() => GameValidator.Validate(droppedPath, "Drag & Drop"));
                GameDetector.Remember(inst.Path);
                return inst;
            }

            case "mods.get":
            {
                var path = p["path"]?.GetValue<string>() ?? throw new ArgumentException("path fehlt");
                var profile = p["profile"]?.GetValue<string>();
                return await Task.Run(() => ModStatus.Read(path, profile));
            }

            case "manifest.refresh":
            {
                var changed = await Manifest.RefreshAsync();
                return new { changed, info = Manifest.Current.Info };
            }

            case "mods.install":
            {
                var path = p["path"]?.GetValue<string>() ?? throw new ArgumentException("path fehlt");
                var profile = p["profile"]?.GetValue<string>();
                var ids = (p["ids"] as JsonArray)?.Select(x => x?.GetValue<string>() ?? "").Where(x => x.Length > 0).ToList() ?? new();
                await Task.Run(() => Installer.InstallAsync(path, profile, ids,
                    (dep, phase, pct, log) => Emit("install.progress", new { id = dep, phase, pct, log })));
                return null;
            }

            case "mods.uninstall":
            {
                var path = p["path"]?.GetValue<string>() ?? throw new ArgumentException("path fehlt");
                await Task.Run(() => Installer.UninstallAsync(path, log => Emit("install.log", new { log })));
                return null;
            }

            case "backup.restore":
            {
                var bid = p["id"]?.GetValue<string>() ?? throw new ArgumentException("id fehlt");
                await Task.Run(() => Installer.RestoreAsync(bid, log => Emit("install.log", new { log })));
                return null;
            }

            case "backup.delete":
                Installer.DeleteBackup(p["id"]?.GetValue<string>() ?? throw new ArgumentException("id fehlt"));
                return null;

            case "game.launch":
            {
                if (p["withLobby"]?.GetValue<bool>() == true)
                    throw new InstallerException("Multiplayer-Start kommt mit Phase 4 (netbridge + Lobby). Bis dahin: „Solo starten“.");
                var path = p["path"]?.GetValue<string>() ?? throw new ArgumentException("path fehlt");
                var store = p["store"]?.GetValue<string>() ?? "OTHER";
                var args = p["args"]?.GetValue<string>() ?? "";
                await GameLauncher.LaunchAsync(path, store, args,
                    (i, step, st) => Emit("launch.step", new { i, step, state = st }),
                    () => Emit("game.exited", new { }));
                if (p["minimize"]?.GetValue<bool>() == true) _form.BeginInvoke(() => _form.WindowCommand("min"));
                return null;
            }

            case "game.running":
                return Installer.GameRunning();

            case "logs.export":
                return await Task.Run(ExportLogs);

            case "log.write":
            {
                var lvl = p["level"]?.GetValue<string>() ?? "INFO";
                var msg = p["msg"]?.GetValue<string>() ?? "";
                if (lvl == "ERROR") Log.Error("UI", msg); else if (lvl == "WARN") Log.Warn("UI", msg); else Log.Info("UI", msg);
                return null;
            }

            case "app.openFolder":
            {
                var kind = p["kind"]?.GetValue<string>();
                var dir = kind switch
                {
                    "logs" => Log.LogDir,
                    "backups" => Installer.BackupRoot,
                    "game" => p["path"]?.GetValue<string>(),
                    _ => null,
                };
                if (dir is not null)
                {
                    Directory.CreateDirectory(dir);
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"\"{dir}\"") { UseShellExecute = true });
                }
                return null;
            }

            case "app.openUrl":
            {
                var url = p["url"]?.GetValue<string>() ?? "";
                // Nur bekannte, sichere Ziele öffnen
                if (url.StartsWith("https://github.com/", StringComparison.Ordinal) || url.StartsWith("https://go.microsoft.com/", StringComparison.Ordinal))
                    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url) { UseShellExecute = true });
                else Log.Warn("LAUNCHER", $"URL blockiert: {url}");
                return null;
            }

            case "window":
                _form.BeginInvoke(() => _form.WindowCommand(p["cmd"]?.GetValue<string>() ?? ""));
                return null;

            default:
                throw new NotSupportedException($"Unbekannte Methode: {method}");
        }
    }

    /// <summary>Packt alle Logs (+ Systeminfo) als ZIP auf den Desktop.</summary>
    private static string ExportLogs()
    {
        var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        var name = $"nightlink-logs-{DateTime.Now:yyyyMMdd-HHmm}.zip";
        var target = Path.Combine(desktop, name);
        using (var zip = ZipFile.Open(target, ZipArchiveMode.Create))
        {
            if (Directory.Exists(Log.LogDir))
            {
                foreach (var f in Directory.GetFiles(Log.LogDir))
                {
                    var entry = zip.CreateEntry("logs/" + Path.GetFileName(f));
                    using var src = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
                    using var dst = entry.Open();
                    src.CopyTo(dst);
                }
            }
            var info = zip.CreateEntry("system.txt");
            using var w = new StreamWriter(info.Open());
            w.WriteLine($"NIGHTLINK {Program.Version}");
            w.WriteLine($"Windows: {Environment.OSVersion} · 64-bit: {Environment.Is64BitOperatingSystem}");
            w.WriteLine($".NET: {Environment.Version}");
            try { w.WriteLine($"WebView2: {CoreWebView2Environment.GetAvailableBrowserVersionString()}"); } catch { }
            w.WriteLine($"Steam läuft: {SystemChecks.SteamRunning()}");
        }
        Log.Info("LAUNCHER", $"Logs exportiert: {target}");
        return name;
    }
}
