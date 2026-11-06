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
