param(
  [string]$InstallerDirectory = 'src-tauri/target/x86_64-pc-windows-msvc/release/bundle',
  [string]$PreviousDirectory = ''
)

$ErrorActionPreference = 'Stop'
if (-not $env:GITHUB_ACTIONS) { throw 'This test installs and removes l8editor. Run it only on a disposable CI machine.' }

$fileTypes = '.ecproj', '.l8pack'
$uninstallKeys = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
)

Add-Type -Namespace Shell -Name Association -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("shlwapi.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern int AssocQueryString(int flags, int value, string extension, string verb, System.Text.StringBuilder result, ref int length);
'@
$ignoreUnknownTypes = 0x400
$executableOfType = 2

function Get-LinkedProgram([string]$Extension) {
  $length = 1024
  $program = [System.Text.StringBuilder]::new($length)
  if ([Shell.Association]::AssocQueryString($ignoreUnknownTypes, $executableOfType, $Extension, 'open', $program, [ref]$length) -ne 0) { return '' }
  $program.ToString()
}

function Find-Installer([string]$Directory, [string]$Pattern) {
  Get-ChildItem $Directory -Recurse -File -Filter $Pattern | Select-Object -First 1
}

function Get-InstalledVersion([string]$Product) {
  Get-ItemProperty $uninstallKeys -ErrorAction SilentlyContinue |
    Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -eq $Product } |
    Select-Object -First 1 -ExpandProperty DisplayVersion
}

function Invoke-Process([string]$File, [string[]]$Arguments, [string]$Action) {
  $process = Start-Process -FilePath $File -ArgumentList $Arguments -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw "$Action failed: $($process.ExitCode)" }
}

function Install-Package($Installer, [string]$Directory) {
  if ($Installer.Extension -eq '.msi') {
    Invoke-Process 'msiexec.exe' @('/i', "`"$($Installer.FullName)`"", "INSTALLDIR=`"$Directory`"", '/qn', '/norestart') "Installing $($Installer.Name)"
  } else {
    Invoke-Process $Installer.FullName @('/S', "/D=$Directory") "Installing $($Installer.Name)"
  }
}

function Uninstall-Package($Installer, [string]$Directory) {
  if ($Installer.Extension -eq '.msi') {
    Invoke-Process 'msiexec.exe' @('/x', "`"$($Installer.FullName)`"", '/qn', '/norestart') "Removing $($Installer.Name)"
  } else {
    $uninstaller = Get-ChildItem $Directory -Filter '*uninstall*.exe' | Select-Object -First 1
    if (-not $uninstaller) { throw 'Uninstaller is missing.' }
    Invoke-Process $uninstaller.FullName @('/S') "Removing $($Installer.Name)"
  }
}

function Test-Window([string]$Executable) {
  $application = Start-Process -FilePath $Executable -PassThru
  try {
    if ($application.WaitForExit(15000)) { throw "Installed application exited during startup: $($application.ExitCode)" }
    $application.Refresh()
    if ($application.MainWindowHandle -eq 0) { throw 'Installed application did not create a native window.' }
    if ($application.MainWindowTitle -like '*kann nicht starten*') { throw 'Installed application could not open its window.' }
    if (-not $application.Responding) { throw 'Installed application is not responding.' }
  } finally {
    if (-not $application.HasExited) {
      Stop-Process -Id $application.Id -Force
      $application.WaitForExit()
    }
  }
}

function Test-Package([string]$Pattern) {
  $installer = Find-Installer $InstallerDirectory $Pattern
  if (-not $installer) { throw "No installer matches $Pattern in $InstallerDirectory." }
  $product, $version = ($installer.Name -split '_')[0, 1]
  $directory = Join-Path $env:LOCALAPPDATA "L8EditorInstallerTest$($installer.Extension.TrimStart('.'))"

  if ($PreviousDirectory) {
    $previous = Find-Installer $PreviousDirectory $Pattern
    if (-not $previous) { throw "No older installer matches $Pattern in $PreviousDirectory." }
    Install-Package $previous $directory
    $installed = Get-InstalledVersion $product
    if ($installed -ne ($previous.Name -split '_')[1]) { throw "Older version is registered as '$installed'." }
    foreach ($type in $fileTypes) { Write-Output "$($previous.Name): $type opens with '$(Get-LinkedProgram $type)'." }
  }

  Install-Package $installer $directory
  $installed = Get-InstalledVersion $product
  if ($installed -ne $version) { throw "Expected version $version after installation, found '$installed'." }
  $executable = Get-ChildItem $directory -Filter '*.exe' | Where-Object { $_.Name -notmatch 'uninstall' } | Select-Object -First 1
  if (-not $executable) { throw 'Installed application executable is missing.' }
  bun scripts/acceptance-smoke.mjs $executable.FullName $version
  if ($LASTEXITCODE -ne 0) { throw 'Acceptance smoke test failed.' }
  Test-Window $executable.FullName
  foreach ($type in $fileTypes) {
    $linked = Get-LinkedProgram $type
    if ($linked -ne $executable.FullName) { throw "$type opens with '$linked' after installing $($installer.Name)." }
  }
  bun scripts/qa/double-click.mjs $executable.FullName
  if ($LASTEXITCODE -ne 0) { throw 'A double-click on a project does not open it.' }

  Uninstall-Package $installer $directory
  $deadline = (Get-Date).AddSeconds(30)
  while ((Test-Path $executable.FullName) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 500 }
  if (Test-Path $executable.FullName) { throw "$($installer.Name) left the application behind." }
  if (Get-InstalledVersion $product) { throw "$($installer.Name) is still registered after removal." }
  foreach ($type in $fileTypes) {
    $linked = Get-LinkedProgram $type
    if ($linked) { throw "$type still opens with '$linked' after removing $($installer.Name)." }
  }
  Write-Output "$($installer.Name): installed, upgraded, linked, started and removed."
}

Test-Package '*.msi'
Test-Package '*-setup.exe'
