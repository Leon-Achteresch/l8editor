param([string]$BundleDirectory = 'src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis')

$ErrorActionPreference = 'Stop'
$installer = Get-ChildItem (Join-Path $BundleDirectory '*-setup.exe') | Select-Object -First 1
if (-not $installer) { throw 'NSIS installer was not built.' }
$installDirectory = Join-Path $env:LOCALAPPDATA 'L8EditorReleaseTest'
$install = Start-Process -FilePath $installer.FullName -ArgumentList @('/S', "/D=$installDirectory") -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "Silent installation failed: $($install.ExitCode)" }
$executable = Get-ChildItem $installDirectory -Filter '*.exe' | Where-Object { $_.Name -notmatch 'uninstall' } | Select-Object -First 1
if (-not $executable) { throw 'Installed application executable is missing.' }
bun scripts/acceptance-smoke.mjs $executable.FullName
if ($LASTEXITCODE -ne 0) { throw 'Acceptance smoke test failed.' }
$application = Start-Process -FilePath $executable.FullName -PassThru
try {
  if ($application.WaitForExit(15000)) { throw "Installed application exited during startup: $($application.ExitCode)" }
  $application.Refresh()
  if ($application.MainWindowHandle -eq 0) { throw 'Installed application did not create a native window.' }
  if (-not $application.Responding) { throw 'Installed application is not responding.' }
  Write-Output 'Windows installer completed and the installed native application opened successfully.'
} finally {
  if (-not $application.HasExited) { Stop-Process -Id $application.Id -Force }
}
$uninstaller = Get-ChildItem $installDirectory -Filter '*uninstall*.exe' | Select-Object -First 1
if (-not $uninstaller) { throw 'Uninstaller is missing.' }
$uninstall = Start-Process -FilePath $uninstaller.FullName -ArgumentList '/S' -Wait -PassThru
if ($uninstall.ExitCode -ne 0) { throw "Silent uninstall failed: $($uninstall.ExitCode)" }
