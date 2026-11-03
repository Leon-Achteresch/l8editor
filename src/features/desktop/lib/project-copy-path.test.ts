import { expect, it } from "vitest";
import { projectCopyPath } from "./project-copy-path";

it("keeps the directory and Unicode name while separating a copy from its source", () => {
  expect(projectCopyPath("/studio/Grüße 1.ecproj", "ecprojx")).toBe("/studio/Grüße 1 Kopie.ecprojx");
  expect(projectCopyPath("C:\\Studio\\Intro.ECPROJX", "ecprojx")).toBe("C:\\Studio\\Intro Kopie.ecprojx");
  expect(projectCopyPath(null, "ecproj")).toBe("Unbenannt Kopie.ecproj");
});
