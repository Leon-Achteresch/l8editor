/** @param {Record<string, string | undefined>} env */
export function validateDesktopAuth(env) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,35}$/.test(env.VITE_APPWRITE_PROJECT_ID ?? "")
    || !/^https:\/\/(?:[a-z0-9-]+\.)?cloud\.appwrite\.io\/v1$/.test(env.VITE_APPWRITE_ENDPOINT ?? "")) {
    throw new Error("Configure VITE_APPWRITE_PROJECT_ID and VITE_APPWRITE_ENDPOINT for the native application.");
  }
}
