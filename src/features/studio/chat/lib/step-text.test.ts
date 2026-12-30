import { expect, it } from "vitest";
import type { ToolResultBlock, ToolUseBlock } from "@/features/ai-chat/types/ai-chat";
import type { StudioWorkStepEntry } from "../types/studio-turn-model";
import { lastingFailures } from "./step-failures";
import { stepText } from "./step-text";

const call = (name: string, input: unknown, id = "a"): ToolUseBlock => ({ type: "tool_use", id, name, input });
const run = (command: string) => call("command_run", { command });
const step = (block: ToolUseBlock, failed: boolean, content = "{}"): StudioWorkStepEntry => ({ kind: "step", key: block.id, call: block, result: { type: "tool_result", tool_use_id: block.id, content, is_error: failed } satisfies ToolResultBlock });

it("names steps in plain words", () => {
  expect(stepText(run("layer.newNull")).name).toBe("Unsichtbare Steuerebene");
  expect(stepText(run("property.set")).name).toBe("Wert ändern");
  expect(stepText(run("engine.batch")).name).toBe("Mehrere Schritte ausführen");
  expect(stepText(call("command_batch", { steps: [{ command: "edit.pasteSvg" }, { command: "ganz.neu" }] }))).toEqual({ name: "Grafik einfügen", detail: "und 1 weitere" });
  expect(stepText(call("command_batch", { steps: ["layer.fade", "layer.setText", "comp.new", "time.set"].map((command) => ({ command })) })).detail).toBe("und 1 weitere");
});

it("never uses the internal name of an unknown command as the step", () => {
  expect(stepText(run("ganz.neu"))).toEqual({ name: "Befehl ausführen", detail: "ganz.neu" });
  expect(stepText(run("constructor")).name).toBe("constructor");
});

it("says what happens to a code scene and what happened to it", () => {
  const scene = (action: string) => call("code_scene", { action, scene: "Auftakt" });
  expect(stepText(scene("preview"))).toEqual({ name: "Szene angesehen", detail: "Auftakt" });
  expect(stepText(scene("render"))).toEqual({ name: "Szene gerechnet", detail: "Auftakt" });
  expect(stepText(scene("render"), true).name).toBe("Szene wird gerechnet");
  expect(stepText(call("space", {}))).toEqual({ name: "Raum geprüft", detail: null });
  expect(stepText(call("code_scene", null), true).name).toBe("Szene wird gerechnet");
});

it("counts only what stayed broken", () => {
  const broken = step(run("effect.apply"), true, "Unbekannt");
  expect(lastingFailures([broken, broken, step(run("effect.apply"), false)])).toBe(0);
  expect(lastingFailures([broken, step(call("command_batch", { steps: [{ command: "effect.apply" }] }), false)])).toBe(0);
  expect(lastingFailures([broken, broken, step(run("layer.setText"), false)])).toBe(1);
  expect(lastingFailures([broken, step(call("export_video", {}), true, "Kein Platz")])).toBe(2);
  expect(lastingFailures([step(run("run_script"), true, "Vom Nutzer abgelehnt.")])).toBe(0);
});
