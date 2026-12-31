import { expect, it } from "vitest";
import { fontFamilies } from "./font-families";

it("quotes family names, keeps generic ones and drops what could end the declaration", () => {
  expect(fontFamilies("")).toBeNull();
  expect(fontFamilies(" , ")).toBeNull();
  expect(fontFamilies("IBM Plex Sans, system-ui")).toBe('"IBM Plex Sans", system-ui');
  expect(fontFamilies('Bad"; } body { color: red')).toBe('"Bad  body  color: red"');
});
