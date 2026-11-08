import { expect, it } from "vitest";
import { validateDesktopAuth } from "./desktop-auth-config.mjs";

const env = {
  VITE_APPWRITE_PROJECT_ID: "l8-editor",
  VITE_APPWRITE_ENDPOINT: "https://fra.cloud.appwrite.io/v1",
};

it("builds with Appwrite configuration and no legacy Clerk key", () => {
  expect(() => validateDesktopAuth(env)).not.toThrow();
});

it.each([
  { VITE_APPWRITE_PROJECT_ID: undefined },
  { VITE_APPWRITE_ENDPOINT: undefined },
  { VITE_APPWRITE_PROJECT_ID: "invalid project" },
  { VITE_APPWRITE_ENDPOINT: "http://fra.cloud.appwrite.io/v1" },
  { VITE_APPWRITE_ENDPOINT: "https://fra.cloud.appwrite.io.evil.example/v1" },
  { VITE_APPWRITE_ENDPOINT: "https://fra.cloud.appwrite.io/v1?project=other" },
])("rejects missing or unsafe Appwrite configuration even with a Clerk key", (invalid) => {
  expect(() => validateDesktopAuth({ ...env, VITE_CLERK_PUBLISHABLE_KEY: "pk_test_legacy", ...invalid })).toThrow("VITE_APPWRITE");
});
