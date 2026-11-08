import { expect, it } from "vitest";
import type { UserIdentity } from "convex/server";
import { isAllowedMember } from "./member_access";

const identity: UserIdentity = { subject: "alice", issuer: "https://test.convex.site", tokenIdentifier: "test|alice", email: "owner@gmail.com", emailVerified: true };
it("allows one exact owner address without admitting the entire public-email domain", () => {
  expect(isAllowedMember(identity, "company.example", "OWNER@gmail.com")).toBe(true);
  expect(isAllowedMember({ ...identity, email: "another@gmail.com" }, "company.example", "owner@gmail.com")).toBe(false);
  expect(isAllowedMember({ ...identity, email: "owner@gmail.com.evil.example" }, "company.example", "owner@gmail.com")).toBe(false);
  expect(isAllowedMember({ ...identity, emailVerified: false }, "company.example", "owner@gmail.com")).toBe(false);
});
