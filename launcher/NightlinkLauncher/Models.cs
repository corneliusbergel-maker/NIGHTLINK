using System.Text.Json;
using System.Text.Json.Serialization;

namespace Nightlink.Launcher;

// Datenmodelle – Feldnamen entsprechen 1:1 launcher/ui/src/bridge.ts (camelCase per JsonOptions).

public sealed record Check(string Label, bool Ok);

public sealed record GameInstall(
    string Id,
    string Store,            // STEAM | GOG | EPIC | XBOX | OTHER
    string Path,
    string? ExeVersion,
    string? Patch,
    bool PhantomLiberty,
    List<Check> Checks,
    bool Supported,
    string? Reason,
    string DetectedBy,
    string? Profile = null,        // Kompatibilitätsprofil, z. B. "2.31"
    string? ProfileStatus = null,  // stable | experimental | planned
    int ContentLevel = 0,          // für Versions-Mix: kleinster gemeinsamer Inhaltsstand (2.31 → 231)
    string? Note = null);

public sealed record DetectionSource(string Id, string Label, string Detail, string Status, int Count); // found | none | skipped

public sealed record ScanDrive(string Letter, string Label, string Type, string State);

public sealed record ScanProgress(string Drive, string CurrentPath, long ScannedDirs, int Found, double Percent, List<ScanDrive> Drives);

public sealed record SystemCheck(string Id, string Label, string Value, string Status); // ok | warn | err

public sealed record ModDep(string Id, string Name, string Repo, string License, string? Installed, string Target, string Status, bool Own = false, string? Note = null);

public sealed record Backup(string Id, string Created, string Label, int Files, long Size);

public sealed record ModState(List<ModDep> Deps, List<Backup> Backups, string CetOverlayKey, string ManifestInfo = "");

public sealed record LaunchStep(string Id, string Label, string Detail);

public static class JsonOptions
{
    public static readonly JsonSerializerOptions Default = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.Never,
        WriteIndented = false,
        PropertyNameCaseInsensitive = true,
    };

    /// <summary>Für Dateien, die Menschen lesen sollen (Installationsprotokoll, backup.json).</summary>
    public static readonly JsonSerializerOptions Indented = new(Default)
    {
        WriteIndented = true,
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
}
