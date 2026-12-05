using System.Collections.Concurrent;
using System.Text;

namespace Nightlink.Launcher;

/// <summary>
/// Einfacher, threadsicherer Logger.
/// Schreibt nach %LOCALAPPDATA%\NIGHTLINK\logs\launcher-JJJJMMTT.log, hält die letzten Zeilen für die UI
/// im Speicher und meldet neue Zeilen an die Oberfläche (Log-Viewer).
/// </summary>
public static class Log
{
    public sealed record Line(string Ts, string Level, string Src, string Msg);

    private static readonly object FileLock = new();
    private static readonly ConcurrentQueue<Line> Ring = new();
    private const int RingMax = 800;

    /// <summary>Daten-Ordner. Standard %LOCALAPPDATA%\NIGHTLINK; für Entwicklung/Tests per Umgebungsvariable NIGHTLINK_HOME umlenkbar.</summary>
    public static string BaseDir { get; } =
        Environment.GetEnvironmentVariable("NIGHTLINK_HOME") is { Length: > 0 } home
            ? home
            : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "NIGHTLINK");
    public static string LogDir { get; } = Path.Combine(BaseDir, "logs");

    /// <summary>Wird von der UI-Bridge gesetzt, um neue Zeilen live anzuzeigen.</summary>
    public static Action<Line>? Sink { get; set; }

    public static void Debug(string src, string msg) => Write("DEBUG", src, msg);
    public static void Info(string src, string msg) => Write("INFO", src, msg);
    public static void Warn(string src, string msg) => Write("WARN", src, msg);
    public static void Error(string src, string msg) => Write("ERROR", src, msg);
    public static void Error(string src, string msg, Exception ex) => Write("ERROR", src, $"{msg}: {ex.GetType().Name}: {ex.Message}\n{ex.StackTrace}");

    public static IReadOnlyList<Line> Snapshot() => Ring.ToArray();

    private static void Write(string level, string src, string msg)
    {
        var now = DateTime.Now;
        var line = new Line(now.ToString("HH:mm:ss"), level, src, msg);
        Ring.Enqueue(line);
        while (Ring.Count > RingMax && Ring.TryDequeue(out _)) { }
        try
        {
            lock (FileLock)
            {
                Directory.CreateDirectory(LogDir);
                var file = Path.Combine(LogDir, $"launcher-{now:yyyyMMdd}.log");
                // FileShare.ReadWrite, damit der ZIP-Export die Datei lesen kann, während wir schreiben
                using var fs = new FileStream(file, FileMode.Append, FileAccess.Write, FileShare.ReadWrite);
                using var sw = new StreamWriter(fs, new UTF8Encoding(false));
                sw.WriteLine($"{now:yyyy-MM-dd HH:mm:ss.fff} [{level,-5}] [{src}] {msg}");
            }
        }
        catch
        {
            // Logging darf den Launcher nie zum Absturz bringen
        }
        try { Sink?.Invoke(line); } catch { /* UI evtl. noch nicht bereit */ }
    }
}
