using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Nightlink.Launcher;

/// <summary>
/// Rahmenloses Hauptfenster mit WebView2. Die Oberfläche kommt aus der eingebetteten index.html
/// und wird über die virtuelle Adresse https://nightlink.ui/ geladen.
/// </summary>
public sealed class MainForm : Form
{
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(10, 10, 15) };
    private HostBridge? _bridge;
    private const int ResizeBorder = 6;

    /// <summary>true, wenn WebView2 CSS „app-region: drag“ selbst unterstützt (Fenster ziehen über die Titelleiste).</summary>
    public bool NativeDrag { get; private set; }

    public MainForm()
    {
        Text = "NIGHTLINK";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        FormBorderStyle = FormBorderStyle.None;
        BackColor = Color.FromArgb(10, 10, 15);
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(1024, 640);
        var wa = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1600, 900);
        Size = new Size(Math.Min(1440, (int)(wa.Width * 0.9)), Math.Min(860, (int)(wa.Height * 0.9)));
        Padding = new Padding(1); // schmaler Rand: dort greift das Größenändern
        Controls.Add(_web);
        Load += async (_, _) => await InitWebViewAsync();
    }

    // Minimieren per Taskleiste trotz rahmenlosem Fenster ermöglichen
    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.Style |= 0x00020000; // WS_MINIMIZEBOX
            return cp;
        }
    }

    private async Task InitWebViewAsync()
    {
        try
        {
            var userData = Path.Combine(Log.BaseDir, "webview");
            var opts = new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var env = await CoreWebView2Environment.CreateAsync(null, userData, opts);
            await _web.EnsureCoreWebView2Async(env);
            var core = _web.CoreWebView2;

            var s = core.Settings;
            var dev = Environment.GetEnvironmentVariable("NIGHTLINK_DEV") == "1";
            s.AreDevToolsEnabled = dev;
            s.AreDefaultContextMenusEnabled = dev;
            s.AreBrowserAcceleratorKeysEnabled = dev; // kein F5/Strg+R (würde den Zustand verwerfen)
            s.IsZoomControlEnabled = false;
            s.IsStatusBarEnabled = false;
            s.AreHostObjectsAllowed = false;
            // Ab WebView2-Runtime 123: CSS app-region: drag. Per Reflection, damit es auch mit älteren Runtimes startet.
            try
            {
                var prop = s.GetType().GetProperty("IsNonClientRegionSupportEnabled", BindingFlags.Public | BindingFlags.Instance);
                if (prop is not null) { prop.SetValue(s, true); NativeDrag = true; }
            }
            catch (Exception ex) { Log.Debug("LAUNCHER", $"Native Drag-Region nicht verfügbar: {ex.Message}"); }

            // Eingebettete Oberfläche bereitstellen
            var uiDir = Path.Combine(Log.BaseDir, "ui");
            Directory.CreateDirectory(uiDir);
            using (var res = Assembly.GetExecutingAssembly().GetManifestResourceStream("ui.index.html")
                             ?? throw new InvalidOperationException("Eingebettete Oberfläche fehlt"))
            using (var fs = File.Create(Path.Combine(uiDir, "index.html")))
                res.CopyTo(fs);
            core.SetVirtualHostNameToFolderMapping("nightlink.ui", uiDir, CoreWebView2HostResourceAccessKind.Deny);

            // Externe Navigation verhindern (Links öffnet der Host im Browser)
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.NavigationStarting += (_, e) =>
            {
                if (!e.Uri.StartsWith("https://nightlink.ui/", StringComparison.Ordinal)) { e.Cancel = true; Log.Warn("LAUNCHER", $"Navigation blockiert: {e.Uri}"); }
            };
            core.ProcessFailed += (_, e) => Log.Error("LAUNCHER", $"WebView2-Prozess fehlgeschlagen: {e.ProcessFailedKind} ({e.Reason})");

            _bridge = new HostBridge(this, core);
            core.Navigate("https://nightlink.ui/index.html?host=1");
            Log.Info("LAUNCHER", $"WebView2 {env.BrowserVersionString} bereit, native Drag-Region: {NativeDrag}");
        }
        catch (WebView2RuntimeNotFoundException)
        {
            Log.Error("LAUNCHER", "WebView2-Runtime fehlt");
            var r = MessageBox.Show(this,
                "Für NIGHTLINK wird die Microsoft Edge WebView2-Runtime benötigt (auf Windows 10/11 meist vorinstalliert).\n\nJetzt die Download-Seite öffnen?",
                "NIGHTLINK – WebView2 fehlt", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (r == DialogResult.Yes)
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("https://go.microsoft.com/fwlink/p/?LinkId=2124703") { UseShellExecute = true });
            Close();
        }
        catch (Exception ex)
        {
            Log.Error("LAUNCHER", "Start der Oberfläche fehlgeschlagen", ex);
            MessageBox.Show(this, $"Die Oberfläche konnte nicht gestartet werden:\n{ex.Message}\n\nDetails: {Log.LogDir}", "NIGHTLINK", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    // ---------------------------------------------------------------- Fensterbefehle aus der Oberfläche
    public void WindowCommand(string cmd)
    {
        switch (cmd)
        {
            case "min": WindowState = FormWindowState.Minimized; break;
            case "max":
                if (WindowState == FormWindowState.Maximized) WindowState = FormWindowState.Normal;
                else { MaximizedBounds = Screen.FromHandle(Handle).WorkingArea; WindowState = FormWindowState.Maximized; }
                break;
            case "close": Close(); break;
            case "drag":
                // Fallback, falls WebView2 app-region nicht unterstützt
                ReleaseCapture();
                SendMessage(Handle, WM_NCLBUTTONDOWN, HTCAPTION, 0);
                break;
        }
    }

    // ---------------------------------------------------------------- Größe ändern am Rand (rahmenloses Fenster)
    protected override void WndProc(ref Message m)
    {
        const int WM_NCHITTEST = 0x84;
        if (m.Msg == WM_NCHITTEST && WindowState == FormWindowState.Normal)
        {
            var p = PointToClient(new Point(unchecked((short)(long)m.LParam), unchecked((short)((long)m.LParam >> 16))));
            bool l = p.X <= ResizeBorder, r = p.X >= ClientSize.Width - ResizeBorder, t = p.Y <= ResizeBorder, b = p.Y >= ClientSize.Height - ResizeBorder;
            int hit = (t, b, l, r) switch
            {
                (true, _, true, _) => 13, (true, _, _, true) => 14, (_, true, true, _) => 16, (_, true, _, true) => 17,
                (true, _, _, _) => 12, (_, true, _, _) => 15, (_, _, true, _) => 10, (_, _, _, true) => 11, _ => 0,
            };
            if (hit != 0) { m.Result = hit; return; }
        }
        base.WndProc(ref m);
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        Log.Sink = null;
        Log.Info("LAUNCHER", "Launcher beendet");
        base.OnFormClosed(e);
    }

    [DllImport("user32.dll")] private static extern bool ReleaseCapture();
    [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);
    private const int WM_NCLBUTTONDOWN = 0xA1;
    private const int HTCAPTION = 0x2;
}
