import { open, save } from "@tauri-apps/plugin-dialog";
import { describe, expect, it, vi } from "vitest";
import { isFileDialogCommand, resolveFileCommand } from "./file-dialogs";

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn(), save: vi.fn() }));

describe("native file commands", () => {
  it("opens projects through a native project picker and preserves cancellation", async () => {
    vi.mocked(open).mockResolvedValueOnce("/studio/test.ecproj").mockResolvedValueOnce(null);
    expect(await resolveFileCommand("file.open", {})).toEqual({ path: "/studio/test.ecproj" });
    expect(await resolveFileCommand("file.open", {})).toBeNull();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ filters: [{ name: "L8 Projekt", extensions: ["ecproj", "ecprojx", "l8pack"] }], multiple: false }));
  });
  it("saves known projects directly but always prompts for Save As", async () => {
    expect(await resolveFileCommand("file.save", {}, "/studio/old.ecproj")).toEqual({ path: "/studio/old.ecproj" });
    expect(save).not.toHaveBeenCalled();
    vi.mocked(save).mockResolvedValue("/studio/new.ecproj");
    expect(await resolveFileCommand("file.saveAs", {}, "/studio/old.ecproj")).toEqual({ path: "/studio/new.ecproj" });
  });
  it("imports multiple media files and keeps command options", async () => {
    vi.mocked(open).mockResolvedValue(["/one.mp4", "/two.png"]);
    expect(await resolveFileCommand("file.import", { addToComp: true })).toEqual({ paths: ["/one.mp4", "/two.png"], addToComp: true });
  });
  it("preserves explicit paths and unrelated commands", async () => {
    expect(await resolveFileCommand("file.open", { path: "/test.ecproj" })).toEqual({ path: "/test.ecproj" });
    expect(await resolveFileCommand("layer.newText", { text: "Hello" })).toEqual({ text: "Hello" });
    expect(open).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });
});

it("includes XML projects in the project picker", async () => {
  vi.mocked(open).mockResolvedValue("/studio/project.ecprojx");
  expect(await resolveFileCommand("file.open", {})).toEqual({ path: "/studio/project.ecprojx" });
  expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ filters: [{ name: "L8 Projekt", extensions: ["ecproj", "ecprojx", "l8pack"] }] }));
});

it("uses a native XML copy picker with a separate filename and preserves cancellation", async () => {
  vi.mocked(save).mockResolvedValueOnce("/studio/Grüße Kopie.ecprojx").mockResolvedValueOnce(null);
  expect(await resolveFileCommand("file.saveCopyAsXml", {}, "/studio/Grüße.ecproj")).toEqual({ path: "/studio/Grüße Kopie.ecprojx" });
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ defaultPath: "/studio/Grüße Kopie.ecprojx", filters: [{ name: "XML-Projekt", extensions: ["ecprojx"] }] }));
  expect(await resolveFileCommand("file.saveCopyAsXml", {}, "/studio/Grüße.ecproj")).toBeNull();
});


it("uses the existing Lottie export command with a native destination picker and keeps options", async () => {
  expect(isFileDialogCommand("file.exportLottie")).toBe(true);
  vi.mocked(save).mockResolvedValueOnce("/exports/brand.lottie").mockResolvedValueOnce(null);
  expect(await resolveFileCommand("file.exportLottie", { textAsShapes: true, comp: 2 })).toEqual({ path: "/exports/brand.lottie", textAsShapes: true, comp: 2 });
  expect(save).toHaveBeenLastCalledWith({ title: "Lottie exportieren", filters: [{ name: "Lottie", extensions: ["json", "lottie"] }], defaultPath: "Animation.json" });
  expect(await resolveFileCommand("file.exportLottie", {})).toBeNull();
  expect(await resolveFileCommand("file.exportLottie", { path: "/exports/explicit.json" })).toEqual({ path: "/exports/explicit.json" });
  expect(save).toHaveBeenCalledTimes(2);
});
