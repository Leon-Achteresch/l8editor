import { expect, it } from "vitest";
import type { AiProfile } from "@/features/ai-chat/types/ai-profile";
import { dataRecipient, footageRecipient } from "./data-recipient";

const profile = (id: AiProfile["id"], baseUrl: string | null, label = "Profil"): AiProfile => ({ id, label, needsKey: false, ready: true, baseUrl, defaultModel: null });

it("names who gets the data, and nobody for models on this device", () => {
  expect(dataRecipient(profile("codex", null), "default")).toEqual({ key: "codex", name: "OpenAI (ChatGPT)" });
  expect(dataRecipient(profile("anthropic", null), "claude-sonnet-5-5")?.name).toBe("Anthropic (Claude)");
  expect(dataRecipient(profile("ollama", "http://localhost:11434/v1"), "qwen3:8b")).toBeNull();
  expect(dataRecipient(profile("custom", "http://127.0.0.1:8000/v1"), "whisper-1")).toBeNull();
  expect(dataRecipient(profile("custom", "http://192.168.0.5:8080/v1"), "whisper-1")?.name).toBe("192.168.0.5:8080");
});

it("asks again for another address and for cloud models of a local program", () => {
  const keys = ["https://a.example/v1", "https://b.example/v1"].map((url) => dataRecipient(profile("custom", url), "m")?.key);
  expect(new Set(keys).size).toBe(2);
  const ollama = profile("ollama", "http://localhost:11434/v1", "Ollama");
  for (const model of ["gpt-oss:120b-cloud", "glm-5:cloud"]) expect(dataRecipient(ollama, model)).toEqual({ key: "ollama:cloud", name: "die Cloud von Ollama" });
  expect(dataRecipient(ollama, "cloudy:8b")).toBeNull();
});

it("asks separately in the studio, because pictures and speech from videos go along there", () => {
  const chat = dataRecipient(profile("codex", null), "default");
  expect(footageRecipient(chat)).toEqual({ key: "studio:codex", name: "OpenAI (ChatGPT)", footage: true });
  expect(footageRecipient(null)).toBeNull();
});
