$ErrorActionPreference = 'Stop'
if (-not $env:GITHUB_ACTIONS) { throw 'This script imports a signing certificate. Run it only on a disposable CI machine.' }
if (-not $env:WINDOWS_CERTIFICATE) { exit 0 }

$file = Join-Path $env:RUNNER_TEMP 'signing.pfx'
try {
  [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($env:WINDOWS_CERTIFICATE))
  $password = ConvertTo-SecureString $env:WINDOWS_CERTIFICATE_PASSWORD -AsPlainText -Force
  $certificate = Import-PfxCertificate -FilePath $file -CertStoreLocation Cert:\CurrentUser\My -Password $password
} finally {
  Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
}
if (-not $certificate.HasPrivateKey -or $certificate.NotAfter -lt (Get-Date)) { throw 'The Windows certificate is expired or has no private key.' }

$config = Join-Path $env:RUNNER_TEMP 'windows-signing.json'
$signing = @{ certificateThumbprint = $certificate.Thumbprint; digestAlgorithm = 'sha256'; timestampUrl = 'http://timestamp.digicert.com' }
@{ bundle = @{ windows = $signing } } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $config -Encoding utf8
"WINDOWS_SIGNING_THUMBPRINT=$($certificate.Thumbprint)" >> $env:GITHUB_ENV
"WINDOWS_SIGNING_CONFIG=$($config -replace '\\', '/')" >> $env:GITHUB_ENV
