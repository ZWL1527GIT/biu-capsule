import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

export type SmtcSession = {
  sourceId: string;
  title: string;
  artist: string;
  status: string;
  isCurrent: boolean;
  position: number;
  duration: number;
};

export function parseSmtcSessions(input: unknown): SmtcSession[] {
  if (!Array.isArray(input)) return [];
  const counts = new Map<string, number>();
  const unique = new Map<string, SmtcSession>();
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || !("sourceId" in entry) || typeof entry.sourceId !== "string") continue;
    const sourceId = entry.sourceId.trim();
    if (!sourceId || /(?:^|[^a-z0-9])biu(?:$|[^a-z0-9])|^(?:electron|electron\.exe)$/i.test(sourceId)) continue;
    const key = sourceId.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (!("title" in entry) || typeof entry.title !== "string" || !entry.title.trim()) continue;
    const seconds = (n: unknown) => typeof n === "number" && Number.isFinite(n) ? Math.max(0, n) : 0;
    unique.set(key, {
      sourceId, title: entry.title.trim(),
      artist: "artist" in entry && typeof entry.artist === "string" ? entry.artist.trim() : "",
      status: "status" in entry && typeof entry.status === "string" ? entry.status.toLowerCase() : "unknown",
      isCurrent: "isCurrent" in entry && entry.isCurrent === true,
      position: seconds("position" in entry ? entry.position : undefined), duration: seconds("duration" in entry ? entry.duration : undefined),
    });
  }
  // GSMTC exposes a source identity, not a stable identifier for individual tabs.
  return [...unique].filter(([key]) => counts.get(key) === 1).map(([, session]) => session)
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId));
}

export const smtcScript = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetGenericArguments().Count -eq 1 -and
  $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*'
} | Select-Object -First 1
function Await-WinRt($operation, [type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (!$task.Wait(3500)) { throw 'WinRT operation timed out' }
  $task.Result
}
$manager = Await-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
while ($true) {
  $current = $manager.GetCurrentSession()
  $currentSource = if ($current) { $current.SourceAppUserModelId } else { '' }
  $rows = @()
  foreach ($session in $manager.GetSessions()) {
    $source = $session.SourceAppUserModelId
    if (!$source -or $source -match '(?:^|[^a-z0-9])biu(?:$|[^a-z0-9])|^(?:electron|electron\.exe)$') { continue }
    try {
      $data = Await-WinRt ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $timeline = $session.GetTimelineProperties()
      $rows += @{
        sourceId = $source; title = $data.Title; artist = $data.Artist;
        status = [string]$session.GetPlaybackInfo().PlaybackStatus;
        position = $timeline.Position.TotalSeconds;
        duration = ($timeline.EndTime - $timeline.StartTime).TotalSeconds;
        isCurrent = $source -eq $currentSource
      }
    } catch {
      # Keep the identity so ambiguous sources cannot become selectable accidentally.
      $rows += @{ sourceId = $source }
    }
  }
  [Console]::WriteLine((ConvertTo-Json -InputObject @($rows) -Compress -Depth 3))
  Start-Sleep -Milliseconds 1500
}
`;

export function watchSmtc(report: (sessions: SmtcSession[], reason?: string) => void): () => void {
  if (process.platform !== "win32") {
    report([], "unsupported-platform");
    return () => {};
  }
  const executable = join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const encoded = Buffer.from(smtcScript, "utf16le").toString("base64");
  const child = spawn(executable, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  const lines = createInterface({ input: child.stdout });
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    lines.close();
    child.kill();
  };
  const fail = (reason: string) => {
    if (stopped) return;
    stop();
    report([], reason);
  };
  const resetTimeout = () => {
    clearTimeout(timer);
    timer = setTimeout(() => fail("reader-timeout"), 10000);
  };
  resetTimeout();
  lines.on("line", line => {
    if (stopped) return;
    let rows: unknown;
    try { rows = JSON.parse(line); } catch { return; }
    if (!Array.isArray(rows)) return;
    resetTimeout();
    report(parseSmtcSessions(rows));
  });
  child.once("error", () => fail("reader-unavailable"));
  child.once("close", () => fail("reader-closed"));
  return stop;
}
