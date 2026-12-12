export type LicenseStatus =
  | { state: "selfBuilt" }
  | { state: "licensed"; email: string; updatesUntil: string }
  | { state: "trial"; daysLeft: number; licenseProblem?: string }
  | { state: "expired"; licenseProblem?: string };
