const macSigningSecrets = [
  "APPLE_CERTIFICATE", "APPLE_CERTIFICATE_PASSWORD", "APPLE_SIGNING_IDENTITY",
  "APPLE_ID", "APPLE_PASSWORD", "APPLE_TEAM_ID",
];

export function checkMacSigning(env) {
  const missing = macSigningSecrets.filter((name) => !env[name]?.trim());
  if (missing.length === macSigningSecrets.length) return false;
  if (missing.length) throw new Error(`Configure all macOS signing secrets or none: ${missing.join(", ")}`);
  return true;
}

export function checkWindowsSigning(env) {
  const certificate = Boolean(env.WINDOWS_CERTIFICATE?.trim());
  const password = Boolean(env.WINDOWS_CERTIFICATE_PASSWORD?.trim());
  if (certificate !== password) throw new Error("Configure WINDOWS_CERTIFICATE together with WINDOWS_CERTIFICATE_PASSWORD or none of them.");
  return certificate;
}
