import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import type { TaskbarSnapshot } from "./taskbar-gap";

const script = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class BiuTaskbarProbe {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  [StructLayout(LayoutKind.Sequential)] public struct BAR {
    public uint size; public IntPtr hwnd; public uint callback, edge; public RECT rect; public IntPtr data;
  }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr window, int attr, out RECT rect, int size);
  public static bool ForegroundCoversBar(int left, int top, int width, int height) {
    IntPtr win=GetForegroundWindow();
    RECT box;
    if(win==IntPtr.Zero || DwmGetWindowAttribute(win,9,out box,Marshal.SizeOf(typeof(RECT)))!=0) return false;
    return box.L<=left+8 && box.R>=left+width-8 && box.T<=top-100 && box.B>=top+height-4;
  }
  [DllImport("shell32.dll")] public static extern UIntPtr SHAppBarMessage(uint message, ref BAR bar);
  public static bool AutoHide() {
    BAR bar = new BAR(); bar.size=(uint)Marshal.SizeOf(typeof(BAR));
    return (SHAppBarMessage(4, ref bar).ToUInt64() & 1UL) != 0;
  }
}
"@
function rect($r) { @{x=$r.X;y=$r.Y;width=$r.Width;height=$r.Height} }
function positive($r) { -not $r.IsEmpty -and $r.Width -gt 0 -and $r.Height -gt 0 }
function snapshot {
  if([BiuTaskbarProbe]::AutoHide()){return @{reason="autohide"}}
  $root=[Windows.Automation.AutomationElement]::RootElement
  $test=New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ClassNameProperty,'Shell_TrayWnd')
  $bar=$root.FindFirst([Windows.Automation.TreeScope]::Children,$test)
  if(!$bar -or $bar.Current.IsOffscreen){return $null}
  $walk=[Windows.Automation.TreeWalker]::RawViewWalker
  function findFrame($node,$depth) {
    if($depth -gt 5){return $null}
    $count=0
    for($q=$walk.GetFirstChild($node);$q;$q=$walk.GetNextSibling($q)){
      if(++$count -gt 32){return $null}
      if($q.Current.AutomationId -eq 'TaskbarFrameRepeater'){return $q}
      $found=findFrame $q ($depth+1)
      if($found){return $found}
    }
    return $null
  }
  $frame=findFrame $bar 0
  if(!$frame){return $null}
  $start=$false; $apps=$false; $tray=$false
  $occupied=@()
  $children=0
  for($el=$walk.GetFirstChild($frame);$el;$el=$walk.GetNextSibling($el)){
    if(++$children -gt 128){return $null}
    $p=$el.Current
    if($p.IsOffscreen){continue}
    if(!(positive $p.BoundingRectangle)){return $null}
    if($p.AutomationId -eq 'StartButton'){$start=$true}
    if($p.ClassName -eq 'Taskbar.TaskListButtonAutomationPeer'){$apps=$true}
    if($p.ClassName -like 'SystemTray.*'){$tray=$true}
    $occupied+=rect $p.BoundingRectangle
  }
  if(!$start -or !$apps -or !$tray){return $null}
  # Include a reserved full tray region as well as visible XAML buttons.
  $test=New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ClassNameProperty,'TrayNotifyWnd')
  $notify=$bar.FindFirst([Windows.Automation.TreeScope]::Children,$test)
  if(!$notify -or $notify.Current.IsOffscreen -or !(positive $notify.Current.BoundingRectangle)){return $null}
  $occupied+=rect $notify.Current.BoundingRectangle
  # Fail closed if another unknown visible UIA host sits beside Win11's known native hosts.
  for($el=$walk.GetFirstChild($bar);$el;$el=$walk.GetNextSibling($el)){
    $p=$el.Current
    if(!$p.IsOffscreen -and (positive $p.BoundingRectangle) -and
       $p.ClassName -notin @('Windows.UI.Composition.DesktopWindowContentBridge','TrayNotifyWnd','ReBarWindow32')){return $null}
    if(!$p.IsOffscreen -and $p.ClassName -eq 'ReBarWindow32' -and (positive $p.BoundingRectangle)){
      $occupied+=rect $p.BoundingRectangle
    }
  }
  if(!(positive $bar.Current.BoundingRectangle)){return $null}
  $bounds=$bar.Current.BoundingRectangle
  if([BiuTaskbarProbe]::ForegroundCoversBar([int]$bounds.X,[int]$bounds.Y,[int]$bounds.Width,[int]$bounds.Height)){return @{reason="fullscreen"}}
  return @{bar=(rect $bounds);occupied=$occupied}
}
for (;;) {
  try { $value=snapshot; if($null -eq $value){'null'} else {ConvertTo-Json -Compress -Depth 5 -InputObject $value} }
  catch { 'null' }
  Start-Sleep -Milliseconds 700
}
`;

export function watchTaskbar(report: (snapshot: TaskbarSnapshot | null, reason?: string) => void) {
  const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  const lines = createInterface({ input: child.stdout });
  lines.on("line", line => {
    if (line.length > 30000) { report(null); return; }
    try {
      const data=JSON.parse(line) as (TaskbarSnapshot & { reason?: string }) | null;
      if (!data?.bar) report(null,data?.reason ?? "unavailable");
      else report(data);
    } catch { report(null,"unavailable"); }
  });
  child.on("error", () => report(null,"probe-failed"));
  child.on("exit", () => report(null,"probe-failed"));
  return () => { lines.close(); child.kill(); };
}
