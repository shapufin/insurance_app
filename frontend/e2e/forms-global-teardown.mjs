import { execFileSync } from "node:child_process";

export default async function formsGlobalTeardown() {
  if (process.platform !== "win32") return;

  const powershell = String.raw`
$ErrorActionPreference = 'Stop'
$listenerProcessIds = & netstat.exe -ano -p tcp | ForEach-Object {
  if ($_ -match '^\s*TCP\s+\S+:(8123|5183)\s+\S+\s+LISTENING\s+(\d+)\s*$') {
    [int]$Matches[2]
  }
} | Sort-Object -Unique
foreach ($serverPid in $listenerProcessIds) {
  $processInfo = Get-CimInstance Win32_Process -Filter "ProcessId=$serverPid" -ErrorAction Stop
  if (-not $processInfo) { continue }
  $commandLine = [string]$processInfo.CommandLine
  $isBackend = $commandLine -match '(?i)manage\.py runserver 127\.0\.0\.1:8123(?:\s|$)'
  $isFrontend = $commandLine -match '(?i)vite\.js.*--port 5183(?:\s|$)'
  if (-not ($isBackend -or $isFrontend)) {
    throw "Refusing to terminate unexpected listener PID $serverPid on the forms E2E ports."
  }
  & taskkill.exe /PID $serverPid /T /F | Out-Null
  if ($LASTEXITCODE -ne 0) {
    throw "taskkill failed for the verified forms E2E server PID $serverPid."
  }
}
`;

  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", powershell], {
    timeout: 15_000,
    windowsHide: true,
    stdio: "pipe",
  });
}
