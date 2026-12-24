import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { useExportActivityStore } from "@/stores/export-activity-store";
import { lastExportFolder } from "./lib/last-export-folder";
import { ProjectExportDialog } from "./ProjectExportDialog";
import type { ExportDialogProps } from "./types/export";

vi.mock("./ExportDialog", () => ({ ExportDialog: ({ onExportStarted }: { onExportStarted: (folder: string, since: number) => void }) => <button onClick={() => onExportStarted("D:/Videos", 4)}>Start</button> }));

it("remembers the folder for the next start of the app and shows the progress outside the dialog", async () => {
  const props = { comp: { id: 1 } } as unknown as ExportDialogProps;
  const { unmount } = render(<ProjectExportDialog {...props} />);
  await userEvent.click(screen.getByRole("button", { name: "Start" }));
  expect(lastExportFolder()).toBe("D:/Videos");
  expect(useExportActivityStore.getState()).toMatchObject({ running: true, since: 4 });
  unmount();
  expect(useExportActivityStore.getState()).toMatchObject({ running: false, since: null });
});
