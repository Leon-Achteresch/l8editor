import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { lastExportFolder } from "./lib/last-export-folder";
import { ProjectExportDialog } from "./ProjectExportDialog";
import type { ExportDialogProps } from "./types/export";

vi.mock("./ExportDialog", () => ({ ExportDialog: ({ onExportStarted }: { onExportStarted: (folder: string) => void }) => <button onClick={() => onExportStarted("D:/Videos")}>Start</button> }));

it("remembers the folder for the next start of the app and shows the progress outside the dialog", async () => {
  const props = { comp: { id: 1 } } as unknown as ExportDialogProps;
  render(<ProjectExportDialog {...props} />);
  await userEvent.click(screen.getByRole("button", { name: "Start" }));
  expect(lastExportFolder()).toBe("D:/Videos");
  expect(useExportActivityStore.getState().running).toBe(true);
});
