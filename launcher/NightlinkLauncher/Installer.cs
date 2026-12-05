using System.Diagnostics;
using System.IO.Compression;
using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Nightlink.Launcher;

/// <summary>Fehler mit verständlicher Meldung für die Oberfläche (ohne Stacktrace im Toast).</summary>
public sealed class InstallerException(string message) : Exception(message);

public sealed record FileEntry(string Path, long Size, string Sha256);

/// <summary>Installationsprotokoll einer Abhängigkeit: Version, Quelle und alle geschriebenen Dateien mit Prüfsumme.</summary>
public sealed record Receipt(string Version, string Asset, string Sha256, string InstalledAt, List<FileEntry> Files);

/// <summary>
/// Was NIGHTLINK in einem Spielordner verändert hat. Liegt unter %LOCALAPPDATA%\NIGHTLINK\games\&lt;id&gt;\state.json.
/// - Created: Dateien, die vorher nicht existierten (werden beim Deinstallieren gelöscht)
/// - Originals: fremde Dateien, die überschrieben wurden; das Original liegt in games\&lt;id&gt;\originals\ und wird beim Deinstallieren zurückgelegt
/// </summary>
public sealed class InstallState
{
    public string GamePath { get; set; } = "";
    public Dictionary<string, Receipt> Deps { get; set; } = new();
    public HashSet<string> Created { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> CreatedDirs { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> Originals { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    public bool CetKeySet { get; set; }

    public static string DirFor(string root) => Path.Combine(Log.BaseDir, "games", GameValidator.IdFor(root));
    public static string OriginalsDir(string root) => Path.Combine(DirFor(root), "originals");
    private static string FileFor(string root) => Path.Combine(DirFor(root), "state.json");

    public static InstallState Load(string root)
    {
        try
        {
            var f = FileFor(root);
            if (File.Exists(f))
            {
                var s = JsonSerializer.Deserialize<InstallState>(File.ReadAllText(f), JsonOptions.Default);
                if (s is not null) return s.Normalized();
            }
        }
        catch (Exception ex) { Log.Warn("INSTALLER", $"Installationsprotokoll nicht lesbar ({root}): {ex.Message}"); }
        return new InstallState { GamePath = root };
    }

    public void Save(string root)
    {
        GamePath = root;
        var f = FileFor(root);
        Directory.CreateDirectory(Path.GetDirectoryName(f)!);
        var tmp = f + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(this, JsonOptions.Indented));
        File.Move(tmp, f, true);
    }

    public InstallState Clone() =>
        JsonSerializer.Deserialize<InstallState>(JsonSerializer.Serialize(this, JsonOptions.Default), JsonOptions.Default)!.Normalized();

    /// <summary>Nach dem Deserialisieren: Pfadvergleiche ohne Groß-/Kleinschreibung (Windows).</summary>
    private InstallState Normalized()
    {
        Created = new(Created ?? new(), StringComparer.OrdinalIgnoreCase);
        CreatedDirs = new(CreatedDirs ?? new(), StringComparer.OrdinalIgnoreCase);
        Originals = new(Originals ?? new(), StringComparer.OrdinalIgnoreCase);
        Deps ??= new();
        return this;
    }
}

/// <summary>Beschreibung eines Backups (backups\&lt;id&gt;\backup.json). Die gesicherten Dateien liegen in backups\&lt;id&gt;\files\.</summary>
public sealed class BackupInfo
{
    public string Id { get; set; } = "";
    public string Kind { get; set; } = "install";          // install | uninstall
    public string GamePath { get; set; } = "";
    public string CreatedAt { get; set; } = "";
    public string Label { get; set; } = "";
    public List<string> Overwritten { get; set; } = new();   // vor der Aktion vorhandene Dateien (Kopie in files\)
    public List<string> CreatedFiles { get; set; } = new();  // durch die Aktion neu angelegt
    public List<string> CreatedDirs { get; set; } = new();
    public List<string> NewOriginals { get; set; } = new();  // fremde Dateien, die bei dieser Aktion erstmals überschrieben wurden
    public List<string> TouchedDeps { get; set; } = new();
    public bool TouchedCetKey { get; set; }
    public InstallState? StateBefore { get; set; }
}

/// <summary>
/// Installiert, aktualisiert, repariert und entfernt die Mod-Frameworks aus den offiziellen GitHub-Releases.
/// Vor jeder Änderung entsteht ein Backup. Alle Schritte werden protokolliert.
/// </summary>
public static class Installer
{
    public delegate void Progress(string id, string phase, double pct, string log);

    /// <summary>Nur eine Änderung am Spielordner gleichzeitig.</summary>
    private static readonly SemaphoreSlim Gate = new(1, 1);

    public static string BackupRoot => Path.Combine(Log.BaseDir, "backups");
    private static string DownloadDir => Path.Combine(Log.BaseDir, "downloads");

    /// <summary>Nur in diese Bereiche des Spielordners darf ein Release-ZIP schreiben.</summary>
    private static readonly string[] AllowedRoots = { "bin/x64/", "red4ext/", "r6/", "engine/", "archive/pc/mod/", "mods/" };

    public const string CetBindings = "bin/x64/plugins/cyber_engine_tweaks/bindings.json";
    /// <summary>CET kodiert eine Tastenkombination als bis zu 4 × 16 Bit, die erste Taste in den obersten Bits.</summary>
    public const ulong CetHomeKey = 0x24UL << 48;   // VK_HOME (Pos1)
    public const ulong CetInsertKey = 0x2DUL << 48; // VK_INSERT (Einfg) – reserviert fürs NIGHTLINK-Menü

    private static readonly Regex BackupIdRx = new(@"^\d{8}-\d{6}(-\d+)?$");

    // ======================================================================== Installieren / Aktualisieren / Reparieren
    public static async Task InstallAsync(string root, string? profile, IReadOnlyCollection<string> ids, Progress progress, CancellationToken ct = default)
    {
        await Gate.WaitAsync(ct);
        try
        {
            EnsureGameNotRunning();
            EnsureWritable(root);
            var m = Manifest.Current;
            var deps = m.Dependencies.Where(d => ids.Contains(d.Id)).OrderBy(d => d.Order).ToList();
            if (deps.Count == 0) throw new InstallerException("Keine installierbare Komponente gewählt.");

            Log.Info("INSTALLER", $"Installation startet in {root} (Profil {profile ?? "Standard"}): {string.Join(", ", deps.Select(d => $"{d.Id} {m.TargetFor(d.Id, profile)}"))}");
            var tx = Txn.Begin(root, "install", "Vor Installation: " + string.Join(", ", deps.Select(d => d.Name)));
            try
            {
                foreach (var dep in deps)
                {
                    ct.ThrowIfCancellationRequested();
                    await InstallOne(tx, dep, m.TargetFor(dep.Id, profile), progress, ct);
                }
                // CET-Overlay-Taste auf Pos1, damit Einfg fürs NIGHTLINK-Menü frei bleibt
                if (File.Exists(Full(root, "bin/x64/plugins/cyber_engine_tweaks.asi")))
                    SetCetKey(tx, msg => progress("cet", "done", 100, msg));
            }
            finally
            {
                tx.Commit();
            }
            Log.Info("INSTALLER", $"Installation abgeschlossen. Backup: {tx.Backup.Id}");
        }
        finally { Gate.Release(); }
    }

    private static async Task InstallOne(Txn tx, Manifest.Dependency dep, string version, Progress progress, CancellationToken ct)
    {
        var root = tx.Root;
        progress(dep.Id, "download", 0, $"{dep.Name} {version}: Release wird gesucht …");
        var zipPath = await DownloadAsync(dep, version, pct => progress(dep.Id, "download", pct, ""), msg => progress(dep.Id, "download", 100, msg), ct);
        var zipHash = Path.GetFileNameWithoutExtension(zipPath);

        using var zip = ZipFile.OpenRead(zipPath);
        var entries = new List<(ZipArchiveEntry E, string Rel)>();
        foreach (var e in zip.Entries)
        {
            var rel = e.FullName.Replace('\\', '/');
            if (rel.Length == 0) continue;
            if (rel.Contains("..") || rel.StartsWith('/') || rel.Contains(':'))
                throw new InstallerException($"{dep.Name}: unsicherer Pfad im ZIP ({rel}). Abgebrochen, nichts verändert.");
            // Dateien nur unterhalb der erlaubten Bereiche; Ordner-Einträge auch als deren Elternordner (z. B. "r6/")
            if (!AllowedRoots.Any(a => rel.StartsWith(a, StringComparison.OrdinalIgnoreCase) || (rel.EndsWith('/') && a.StartsWith(rel, StringComparison.OrdinalIgnoreCase))))
                throw new InstallerException($"{dep.Name}: Datei außerhalb der erlaubten Bereiche ({rel}). Abgebrochen, nichts verändert.");
            entries.Add((e, rel));
        }
        var files = entries.Where(x => !x.Rel.EndsWith('/')).ToList();

        // Backup: alles sichern, was gleich überschrieben wird
        tx.TouchDep(dep.Id);
        progress(dep.Id, "backup", 0, $"{dep.Name}: Backup von {files.Count(f => File.Exists(Full(root, f.Rel)))} vorhandenen Dateien …");
        foreach (var (_, rel) in files) tx.PrepareWrite(rel);
        foreach (var (_, rel) in entries.Where(x => x.Rel.EndsWith('/'))) tx.EnsureDir(Full(root, rel));

        // Entpacken (erst in .nltmp, dann atomar ersetzen)
        progress(dep.Id, "extract", 0, $"{dep.Name}: {files.Count} Dateien werden entpackt …");
        var written = new List<FileEntry>();
        foreach (var (e, rel) in files)
        {
            ct.ThrowIfCancellationRequested();
            written.Add(Extract(e, root, rel));
        }

        // Prüfen
        progress(dep.Id, "verify", 0, $"{dep.Name}: Dateien werden geprüft …");
        foreach (var f in written)
        {
            var fi = new FileInfo(Full(root, f.Path));
            if (!fi.Exists || fi.Length != f.Size) throw new InstallerException($"{dep.Name}: {f.Path} fehlt nach dem Entpacken oder ist unvollständig.");
        }
        if (dep.VersionFile is not null)
        {
            var v = ModStatus.ReadVersion(Full(root, dep.VersionFile));
            if (v is not null && GameValidator.ParseVer(v) != GameValidator.ParseVer(version))
                Log.Warn("INSTALLER", $"{dep.Name}: Dateiversion {v} weicht vom Release {version} ab (Release-Tag maßgeblich)");
        }

        tx.State.Deps[dep.Id] = new Receipt(version, Path.GetFileName(zipPath), zipHash, DateTime.Now.ToString("s"), written);
        tx.SaveState();
        progress(dep.Id, "done", 100, $"✓ {dep.Name} {version} installiert ({written.Count} Dateien)");
    }

    private static FileEntry Extract(ZipArchiveEntry e, string root, string rel)
    {
        var target = Full(root, rel);
        var tmp = target + ".nltmp";
        try
        {
            using (var src = e.Open())
            using (var dst = new FileStream(tmp, FileMode.Create, FileAccess.Write, FileShare.None))
                src.CopyTo(dst);
            File.Move(tmp, target, true);
        }
        catch (IOException ex)
        {
            try { File.Delete(tmp); } catch { }
            throw new InstallerException($"{rel} konnte nicht geschrieben werden ({ex.Message}). Läuft das Spiel oder ein anderes Programm mit dieser Datei?");
        }
        return new FileEntry(rel, new FileInfo(target).Length, HashFile(target));
    }

    // ======================================================================== Download
    private sealed record Asset(string Name, string Url, long Size, string Sha256);

    /// <summary>Lädt das Release-ZIP (oder nimmt es aus dem Download-Cache) und prüft die SHA-256-Prüfsumme. Ergebnis: downloads\&lt;sha256&gt;.zip.</summary>
    private static async Task<string> DownloadAsync(Manifest.Dependency dep, string version, Action<double> pct, Action<string> log, CancellationToken ct)
    {
        Directory.CreateDirectory(DownloadDir);
        string? pinned = null;
        dep.Sha256?.TryGetValue(version, out pinned);

        // Cache-Treffer: gleiche Prüfsumme → kein Netzwerk nötig
        if (pinned is not null)
        {
            var cached = Path.Combine(DownloadDir, pinned.ToLowerInvariant() + ".zip");
            if (File.Exists(cached) && HashFile(cached) == pinned.ToLowerInvariant())
            {
                log($"{dep.Name} {version}: aus dem Download-Cache (Prüfsumme OK)");
                return cached;
            }
        }

        var asset = await ResolveAssetAsync(dep, version, pinned, ct);
        var target = Path.Combine(DownloadDir, asset.Sha256 + ".zip");
        var part = target + ".part";
        log($"{dep.Name} {version}: lade {asset.Name} ({asset.Size / 1024.0 / 1024.0:0.0} MB) von github.com/{dep.Repo}");

        using (var res = await Net.Http.GetAsync(asset.Url, HttpCompletionOption.ResponseHeadersRead, ct))
        {
            if (!res.IsSuccessStatusCode) throw new InstallerException($"Download von {asset.Name} fehlgeschlagen (HTTP {(int)res.StatusCode}).");
            var total = res.Content.Headers.ContentLength ?? asset.Size;
            await using var src = await res.Content.ReadAsStreamAsync(ct);
            await using var dst = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None);
            var buf = new byte[81920];
            long done = 0; var lastPct = -5.0; int n;
            while ((n = await src.ReadAsync(buf, ct)) > 0)
            {
                await dst.WriteAsync(buf.AsMemory(0, n), ct);
                done += n;
                var p = total > 0 ? done * 100.0 / total : 0;
                if (p - lastPct >= 2) { lastPct = p; pct(p); }
            }
        }

        var hash = HashFile(part);
        if (hash != asset.Sha256)
        {
            File.Delete(part);
            Log.Error("INSTALLER", $"{asset.Name}: Prüfsumme {hash} ≠ erwartet {asset.Sha256}");
            throw new InstallerException($"{asset.Name}: Prüfsumme stimmt nicht. Die Datei wurde verworfen, am Spiel wurde nichts verändert.");
        }
        File.Move(part, target, true);
        log($"{dep.Name} {version}: Download fertig, Prüfsumme OK");
        return target;
    }

    private static async Task<Asset> ResolveAssetAsync(Manifest.Dependency dep, string version, string? pinned, CancellationToken ct)
    {
        var tag = (dep.TagPrefix ?? "v") + version;
        using var req = new HttpRequestMessage(HttpMethod.Get, $"https://api.github.com/repos/{dep.Repo}/releases/tags/{tag}");
        req.Headers.Accept.ParseAdd("application/vnd.github+json");
        HttpResponseMessage res;
        try { res = await Net.Http.SendAsync(req, ct); }
        catch (HttpRequestException ex) { throw new InstallerException($"GitHub nicht erreichbar ({ex.Message}). Internetverbindung prüfen."); }
        using (res)
        {
            if (res.StatusCode == HttpStatusCode.NotFound) throw new InstallerException($"Release {tag} von {dep.Repo} nicht gefunden.");
            if (res.StatusCode is HttpStatusCode.Forbidden or (HttpStatusCode)429)
                throw new InstallerException("GitHub-Anfragelimit erreicht (60 pro Stunde ohne Anmeldung). Bitte später erneut versuchen.");
            if (!res.IsSuccessStatusCode) throw new InstallerException($"GitHub antwortet mit HTTP {(int)res.StatusCode} für {dep.Repo} {tag}.");

            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            var rx = new Regex(dep.AssetPattern);
            var hits = doc.RootElement.GetProperty("assets").EnumerateArray()
                .Where(a => rx.IsMatch(a.GetProperty("name").GetString() ?? "")).ToList();
            if (hits.Count != 1)
                throw new InstallerException($"{dep.Name} {tag}: {hits.Count} passende Dateien im Release statt genau einer (Muster {dep.AssetPattern}). Manifest muss angepasst werden.");
            var a = hits[0];
            var url = a.GetProperty("browser_download_url").GetString() ?? "";
            if (!url.StartsWith($"https://github.com/{dep.Repo}/releases/download/", StringComparison.OrdinalIgnoreCase))
                throw new InstallerException($"{dep.Name}: unerwartete Download-Adresse ({url}).");
            string? digest = a.TryGetProperty("digest", out var dg) && dg.ValueKind == JsonValueKind.String ? dg.GetString() : null;
            if (digest?.StartsWith("sha256:") == true) digest = digest[7..];

            var sha = (pinned ?? digest)?.ToLowerInvariant()
                      ?? throw new InstallerException($"{dep.Name} {version}: keine Prüfsumme bekannt (weder im Manifest noch bei GitHub). Aus Sicherheitsgründen nicht installiert.");
            if (pinned is not null && digest is not null && !digest.Equals(pinned, StringComparison.OrdinalIgnoreCase))
                throw new InstallerException($"{dep.Name} {version}: Die Datei bei GitHub hat eine andere Prüfsumme als im Manifest. Nicht installiert, bitte melden.");
            return new Asset(a.GetProperty("name").GetString()!, url, a.GetProperty("size").GetInt64(), sha);
        }
    }

    // ======================================================================== CET-Overlay-Taste
    /// <summary>
    /// Setzt die CET-Overlay-Taste auf Pos1, aber nur, wenn noch keine Taste gesetzt ist oder sie auf Einfg liegt.
    /// bindings.json: { "cet": { "overlay_key": &lt;Kombination&gt; } }
    /// </summary>
    private static void SetCetKey(Txn tx, Action<string> log)
    {
        var full = Full(tx.Root, CetBindings);
        JsonObject doc;
        try { doc = File.Exists(full) ? JsonNode.Parse(File.ReadAllText(full)) as JsonObject ?? new() : new(); }
        catch { doc = new(); Log.Warn("INSTALLER", "bindings.json war nicht lesbar und wird neu geschrieben (Backup vorhanden)"); }

        var cet = doc["cet"] as JsonObject;
        ulong cur = 0;
        try { cur = cet?["overlay_key"]?.GetValue<ulong>() ?? 0; } catch { cur = 0; }
        if (cur != 0 && cur != CetInsertKey)
        {
            log($"CET-Overlay-Taste bleibt {ModStatus.KeyName(cur)} (von dir gesetzt)");
            return;
        }
        tx.PrepareWrite(CetBindings);
        if (cet is null) { cet = new JsonObject(); doc["cet"] = cet; }
        cet["overlay_key"] = CetHomeKey;
        File.WriteAllText(full, doc.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        tx.State.CetKeySet = true;
        tx.Backup.TouchedCetKey = true;
        log(cur == CetInsertKey ? "CET-Overlay-Taste von EINFG auf POS1 verlegt (EINFG ist fürs NIGHTLINK-Menü)" : "CET-Overlay-Taste auf POS1 gesetzt");
    }

    // ======================================================================== Deinstallieren
    /// <summary>Stellt den Originalzustand her: von NIGHTLINK angelegte Dateien löschen, überschriebene Originale zurücklegen.</summary>
    public static async Task UninstallAsync(string root, Action<string> log)
    {
        await Gate.WaitAsync();
        try
        {
            EnsureGameNotRunning();
            EnsureWritable(root);
            var state = InstallState.Load(root);
            if (state.Created.Count == 0 && state.Originals.Count == 0)
            {
                log("NIGHTLINK hat in diesem Spielordner nichts installiert. Nichts zu tun.");
                Log.Info("INSTALLER", $"Deinstallation {root}: nichts zu tun");
                return;
            }
            Log.Info("INSTALLER", $"Deinstallation startet in {root}: {state.Created.Count} eigene Dateien, {state.Originals.Count} Originale");
            var tx = Txn.Begin(root, "uninstall", "Vor Deinstallation", state);
            tx.Backup.TouchedDeps = state.Deps.Keys.ToList();
            tx.Backup.TouchedCetKey = true;
            try
            {
                log($"Backup des aktuellen Stands wird angelegt …");
                var deleted = 0;
                foreach (var rel in state.Created.ToList())
                {
                    var f = Full(root, rel);
                    if (!File.Exists(f)) continue;
                    tx.BackupFile(rel);
                    File.Delete(f);
                    deleted++;
                }
                log($"{deleted} von NIGHTLINK installierte Dateien entfernt");

                var restored = 0;
                foreach (var rel in state.Originals.ToList())
                {
                    var src = Path.Combine(InstallState.OriginalsDir(root), rel.Replace('/', '\\'));
                    if (!File.Exists(src)) { log($"⚠ Original fehlt im Speicher: {rel}"); Log.Warn("INSTALLER", $"Original fehlt: {rel}"); continue; }
                    var f = Full(root, rel);
                    if (File.Exists(f)) tx.BackupFile(rel);
                    Directory.CreateDirectory(Path.GetDirectoryName(f)!);
                    File.Copy(src, f, true);
                    restored++;
                }
                if (restored > 0) log($"{restored} ursprüngliche Dateien zurückgelegt");

                // Laufzeit-Caches der installierten Mods (z. B. redscript r6\cache\modded)
                foreach (var dep in Manifest.Current.Dependencies.Where(d => state.Deps.ContainsKey(d.Id)))
                    foreach (var c in dep.Cleanup ?? new())
                    {
                        var p = Full(root, c);
                        if (Directory.Exists(p)) { Directory.Delete(p, true); log($"Cache entfernt: {c}"); }
                        else if (File.Exists(p)) { File.Delete(p); log($"Cache entfernt: {c}"); }
                    }

                var kept = new List<string>();
                foreach (var dir in state.CreatedDirs.OrderByDescending(d => d.Length))
                {
                    var p = Full(root, dir);
                    if (!Directory.Exists(p)) continue;
                    if (!Directory.EnumerateFileSystemEntries(p).Any()) Directory.Delete(p);
                    else kept.Add(dir);
                }
                // Nur die obersten behaltenen Ordner melden
                foreach (var k in kept.Where(k => !kept.Any(o => o != k && k.StartsWith(o.TrimEnd('/') + "/", StringComparison.OrdinalIgnoreCase))))
                    log($"Ordner bleibt, weil er weitere Dateien enthält (z. B. Logs oder eigene Mods): {k}");

                tx.State.Deps.Clear();
                tx.State.Created.Clear();
                tx.State.CreatedDirs.Clear();
                tx.State.Originals.Clear();
                tx.State.CetKeySet = false;
                log("✓ Originalzustand wiederhergestellt");
            }
            finally { tx.Commit(); }
            Log.Info("INSTALLER", $"Deinstallation abgeschlossen. Backup: {tx.Backup.Id}");
        }
        finally { Gate.Release(); }
    }

    // ======================================================================== Backups
    public static async Task RestoreAsync(string id, Action<string> log)
    {
        await Gate.WaitAsync();
        try
        {
            var info = LoadBackup(id);
            var root = info.GamePath;
            EnsureGameNotRunning();
            EnsureWritable(root);
            var dir = Path.Combine(BackupRoot, id, "files");
            Log.Info("INSTALLER", $"Backup {id} ({info.Label}) wird in {root} wiederhergestellt");

            foreach (var rel in info.CreatedFiles)
            {
                var f = Full(root, rel);
                if (File.Exists(f)) File.Delete(f);
            }
            var n = 0;
            foreach (var rel in info.Overwritten)
            {
                var src = Path.Combine(dir, rel.Replace('/', '\\'));
                if (!File.Exists(src)) { Log.Warn("INSTALLER", $"Backup {id}: {rel} fehlt"); continue; }
                var f = Full(root, rel);
                Directory.CreateDirectory(Path.GetDirectoryName(f)!);
                File.Copy(src, f, true);
                n++;
            }
            foreach (var d in info.CreatedDirs.OrderByDescending(d => d.Length))
            {
                var p = Full(root, d);
                if (Directory.Exists(p) && !Directory.EnumerateFileSystemEntries(p).Any()) Directory.Delete(p);
            }

            // Protokoll zusammenführen: Stand vor dem Backup + spätere Änderungen, die dieses Backup nicht betrifft
            var cur = InstallState.Load(root);
            var before = info.StateBefore ?? new InstallState();
            var ns = new InstallState { GamePath = root, Deps = new(cur.Deps) };
            foreach (var x in before.Created.Concat(cur.Created.Except(info.CreatedFiles, StringComparer.OrdinalIgnoreCase)))
                if (File.Exists(Full(root, x))) ns.Created.Add(x);
            foreach (var x in before.CreatedDirs.Concat(cur.CreatedDirs.Except(info.CreatedDirs, StringComparer.OrdinalIgnoreCase)))
                if (Directory.Exists(Full(root, x))) ns.CreatedDirs.Add(x);
            foreach (var x in before.Originals.Concat(cur.Originals.Except(info.NewOriginals, StringComparer.OrdinalIgnoreCase)))
                ns.Originals.Add(x);
            foreach (var depId in info.TouchedDeps)
            {
                if (before.Deps.TryGetValue(depId, out var r)) ns.Deps[depId] = r;
                else ns.Deps.Remove(depId);
            }
            ns.CetKeySet = info.TouchedCetKey ? before.CetKeySet : cur.CetKeySet;
            ns.Save(root);

            log($"{n} Dateien zurückgelegt, {info.CreatedFiles.Count} neu angelegte entfernt");
            Log.Info("INSTALLER", $"Backup {id} wiederhergestellt: {n} Dateien zurück, {info.CreatedFiles.Count} entfernt");
        }
        finally { Gate.Release(); }
    }

    public static void DeleteBackup(string id)
    {
        if (!BackupIdRx.IsMatch(id)) throw new InstallerException("Ungültige Backup-Kennung.");
        var dir = Path.Combine(BackupRoot, id);
        if (Directory.Exists(dir)) Directory.Delete(dir, true);
        Log.Info("INSTALLER", $"Backup {id} gelöscht");
    }

    public static BackupInfo LoadBackup(string id)
    {
        if (!BackupIdRx.IsMatch(id)) throw new InstallerException("Ungültige Backup-Kennung.");
        var f = Path.Combine(BackupRoot, id, "backup.json");
        if (!File.Exists(f)) throw new InstallerException($"Backup {id} nicht gefunden.");
        return JsonSerializer.Deserialize<BackupInfo>(File.ReadAllText(f), JsonOptions.Default)
               ?? throw new InstallerException($"Backup {id} ist beschädigt.");
    }

    /// <summary>Backups eines Spielordners, neueste zuerst.</summary>
    public static List<Backup> ListBackups(string root)
    {
        var list = new List<Backup>();
        if (!Directory.Exists(BackupRoot)) return list;
        foreach (var d in Directory.GetDirectories(BackupRoot).OrderByDescending(x => x))
        {
            try
            {
                var info = LoadBackup(Path.GetFileName(d));
                if (!GameDetector.SamePath(info.GamePath, root)) continue;
                var filesDir = Path.Combine(d, "files");
                long size = Directory.Exists(filesDir) ? Directory.GetFiles(filesDir, "*", SearchOption.AllDirectories).Sum(f => new FileInfo(f).Length) : 0;
                var created = DateTime.TryParse(info.CreatedAt, out var t) ? t.ToString("dd.MM.yyyy HH:mm") : info.CreatedAt;
                list.Add(new Backup(info.Id, created, info.Label, info.Overwritten.Count, size));
            }
            catch (Exception ex) { Log.Debug("INSTALLER", $"Backup-Ordner {d} übersprungen: {ex.Message}"); }
        }
        return list;
    }

    // ======================================================================== Hilfen
    public static string Full(string root, string rel)
    {
        var full = Path.GetFullPath(Path.Combine(root, rel.Replace('/', '\\').TrimEnd('\\')));
        var r = Path.GetFullPath(root).TrimEnd('\\') + "\\";
        if (!full.StartsWith(r, StringComparison.OrdinalIgnoreCase)) throw new InstallerException($"Pfad außerhalb des Spielordners: {rel}");
        return full;
    }

    public static string HashFile(string path)
    {
        using var s = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        return Convert.ToHexString(SHA256.HashData(s)).ToLowerInvariant();
    }

    public static bool GameRunning()
    {
        try { return Process.GetProcessesByName("Cyberpunk2077").Length > 0; } catch { return false; }
    }

    private static void EnsureGameNotRunning()
    {
        if (GameRunning()) throw new InstallerException("Cyberpunk 2077 läuft gerade. Bitte das Spiel beenden und erneut versuchen.");
    }

    private static void EnsureWritable(string root)
    {
        if (!File.Exists(Path.Combine(root, "bin", "x64", GameValidator.ExeName)))
            throw new InstallerException($"In „{root}“ wurde das Spiel nicht mehr gefunden.");
        var probe = Path.Combine(root, "bin", "x64", ".nightlink-write-test");
        try { File.WriteAllText(probe, "ok"); File.Delete(probe); }
        catch (UnauthorizedAccessException)
        {
            throw new InstallerException("Keine Schreibrechte im Spielordner (liegt er unter „Programme“?). NIGHTLINK schließen, per Rechtsklick „Als Administrator ausführen“ und erneut versuchen.");
        }
        catch (IOException ex) { throw new InstallerException($"Spielordner nicht beschreibbar: {ex.Message}"); }
    }

    /// <summary>Eine Änderung am Spielordner mit zugehörigem Backup und Installationsprotokoll.</summary>
    private sealed class Txn
    {
        public required string Root { get; init; }
        public required InstallState State { get; init; }
        public required BackupInfo Backup { get; init; }
        public required string BackupDir { get; init; }

        public static Txn Begin(string root, string kind, string label, InstallState? state = null)
        {
            state ??= InstallState.Load(root);
            Directory.CreateDirectory(BackupRoot);
            var id = DateTime.Now.ToString("yyyyMMdd-HHmmss");
            for (var i = 2; Directory.Exists(Path.Combine(BackupRoot, id)); i++) id = $"{DateTime.Now:yyyyMMdd-HHmmss}-{i}";
            var dir = Path.Combine(BackupRoot, id);
            Directory.CreateDirectory(dir);
            var b = new BackupInfo { Id = id, Kind = kind, GamePath = root, CreatedAt = DateTime.Now.ToString("s"), Label = label, StateBefore = state.Clone() };
            Log.Info("INSTALLER", $"Backup {id} angelegt ({label})");
            return new Txn { Root = root, State = state, Backup = b, BackupDir = dir };
        }

        public void TouchDep(string id) { if (!Backup.TouchedDeps.Contains(id)) Backup.TouchedDeps.Add(id); }

        /// <summary>Vor dem Schreiben einer Datei: sichern (falls vorhanden) bzw. als neu anlegen vermerken.</summary>
        public void PrepareWrite(string rel)
        {
            var full = Full(Root, rel);
            if (File.Exists(full))
            {
                BackupFile(rel);
                if (!State.Created.Contains(rel) && !State.Originals.Contains(rel))
                {
                    // Fremde Datei (nicht von NIGHTLINK): Original dauerhaft aufheben, damit „Deinstallieren“ sie zurücklegen kann
                    var store = Path.Combine(InstallState.OriginalsDir(Root), rel.Replace('/', '\\'));
                    Directory.CreateDirectory(Path.GetDirectoryName(store)!);
                    File.Copy(full, store, true);
                    State.Originals.Add(rel);
                    Backup.NewOriginals.Add(rel);
                    Log.Warn("INSTALLER", $"Vorhandene Datei wird ersetzt (nicht von NIGHTLINK, Original gesichert): {rel}");
                }
            }
            else
            {
                EnsureDir(Path.GetDirectoryName(full)!);
                if (State.Created.Add(rel)) Backup.CreatedFiles.Add(rel);
            }
        }

        /// <summary>Kopiert eine vorhandene Datei einmal pro Aktion in den Backup-Ordner.</summary>
        public void BackupFile(string rel)
        {
            if (Backup.Overwritten.Contains(rel, StringComparer.OrdinalIgnoreCase)) return;
            var dst = Path.Combine(BackupDir, "files", rel.Replace('/', '\\'));
            Directory.CreateDirectory(Path.GetDirectoryName(dst)!);
            File.Copy(Full(Root, rel), dst, true);
            Backup.Overwritten.Add(rel);
        }

        /// <summary>Legt einen Ordner an und merkt sich alle dabei neu entstandenen Ordner.</summary>
        public void EnsureDir(string fullDir)
        {
            var rootFull = Path.GetFullPath(Root).TrimEnd('\\');
            var missing = new Stack<string>();
            var d = Path.GetFullPath(fullDir).TrimEnd('\\');
            while (d.Length > rootFull.Length && !Directory.Exists(d)) { missing.Push(d); d = Path.GetDirectoryName(d)!; }
            foreach (var m in missing)
            {
                Directory.CreateDirectory(m);
                var rel = m[(rootFull.Length + 1)..].Replace('\\', '/') + "/";
                if (State.CreatedDirs.Add(rel)) Backup.CreatedDirs.Add(rel);
            }
        }

        public void SaveState() => State.Save(Root);

        public void Commit()
        {
            SaveState();
            File.WriteAllText(Path.Combine(BackupDir, "backup.json"), JsonSerializer.Serialize(Backup, JsonOptions.Indented));
        }
    }
}
