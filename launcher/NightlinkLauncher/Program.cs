using System.Reflection;

namespace Nightlink.Launcher;

internal static class Program
{
    public static string Version { get; } =
        Assembly.GetExecutingAssembly().GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0] ?? "0.0.0";

    [STAThread]
    private static void Main()
    {
        // Nur eine Instanz gleichzeitig
        using var mutex = new Mutex(true, "NIGHTLINK.Launcher.SingleInstance", out var first);
        if (!first)
        {
            MessageBox.Show("NIGHTLINK läuft bereits.", "NIGHTLINK", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
        Application.ThreadException += (_, e) => Log.Error("LAUNCHER", "Unbehandelter Fehler (UI)", e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => { if (e.ExceptionObject is Exception ex) Log.Error("LAUNCHER", "Unbehandelter Fehler", ex); };
        TaskScheduler.UnobservedTaskException += (_, e) => { Log.Error("LAUNCHER", "Unbeobachteter Task-Fehler", e.Exception); e.SetObserved(); };

        Log.Info("LAUNCHER", $"NIGHTLINK Launcher {Version} startet · Windows {Environment.OSVersion.Version} · .NET {Environment.Version}");
        Log.Info("LAUNCHER", $"Daten/Logs: {Log.BaseDir}");

        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new MainForm());
    }
}
