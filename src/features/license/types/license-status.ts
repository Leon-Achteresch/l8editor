export type LicenseStatus =
  | { state: "selfBuilt" }
  | { state: "licensed"; email: string; updatesUntil: string }
  | { state: "trial"; daysLeft: number }
  | { state: "expired" };
