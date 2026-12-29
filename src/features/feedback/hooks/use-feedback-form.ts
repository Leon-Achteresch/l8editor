import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { errorMessage } from "@/lib/error-message";
import { captureApp } from "../lib/capture-app";
import { copyImage } from "../lib/copy-image";
import { copyText as copyToClipboard } from "../lib/copy-text";
import { isCliReady, saveReport, sendIssue } from "../lib/feedback-client";
import { EMPTY_DRAFT, useFeedbackStore } from "../lib/feedback-store";
import { acceptedBody } from "../lib/issue-body";
import { issueLink, issueTitle, openIssue } from "../lib/issue-link";
import type { FeedbackDraft, ReportPart, ReportPartId } from "../types/feedback-draft";
import type { FeedbackFinish, FeedbackNotice, FeedbackTask } from "../types/feedback-form";
import { useReportFacts } from "./use-report-facts";

const CLI_CHECK_MS = 5 * 60_000;
const MISSING = "Beschreib kurz, was los ist.";
const OFFLINE = "Kein Internet. Deine Meldung bleibt gespeichert.";
const COPIED = "Text kopiert.";
const UNCLEAR = "GitHub hat nicht geantwortet. Vielleicht ist die Meldung trotzdem angekommen. Beim nächsten Senden wird das zuerst geprüft.";
const EARLIER = "Deine frühere Fassung war schon angekommen. Ergänze Änderungen dort als Kommentar.";
const NO_PARTS: ReportPart[] = [];

export function useFeedbackForm(id: string, onFinish: FeedbackFinish) {
  const stored = useFeedbackStore((state) => state.drafts.find((candidate) => candidate.id === id));
  const screenshot = useFeedbackStore((state) => state.screenshots[id]) ?? null;
  const store = useFeedbackStore.getState;
  const { parts: known, redact, refresh, pending, namesUnknown } = useReportFacts(id);
  const finish = useRef(onFinish);
  useEffect(() => { finish.current = onFinish; });
  const [finished, setFinished] = useState(false);
  const cli = useQuery({ queryKey: ["feedback", "cli"], queryFn: isCliReady, enabled: isTauri(), networkMode: "always", staleTime: CLI_CHECK_MS, retry: false });
  const [task, setTask] = useState<FeedbackTask | null>(null);
  const [notice, setNotice] = useState<FeedbackNotice | null>(null);
  const draft = stored?.draft ?? EMPTY_DRAFT;
  const parts = known ?? NO_PARTS;
  const text = (clean = redact) => ({ title: issueTitle(draft, clean), body: acceptedBody(draft, parts, clean) });
  const markdown = async () => {
    const { title, body } = text(await refresh());
    return `# ${title}\n\n${body}`;
  };
  const settle = (state: "opened" | "sent", url: string) => {
    setFinished(true);
    store().update(id, { state, url });
    finish.current(state, url);
  };

  async function run(name: FeedbackTask, failure: string, work: () => Promise<FeedbackNotice | null>) {
    if (task) return;
    setTask(name);
    setNotice(null);
    try { setNotice(await work()); }
    catch (reason) { setNotice({ tone: "error", text: errorMessage(reason, failure) }); }
    finally { setTask(null); }
  }

  function submission(name: FeedbackTask, failure: string, work: () => Promise<FeedbackNotice | null>) {
    if (!draft.description.trim()) { setNotice({ tone: "error", text: MISSING, field: "description" }); return; }
    if (!navigator.onLine) { setNotice({ tone: "error", text: OFFLINE }); return; }
    void run(name, failure, work);
  }

  function open(event?: FormEvent) {
    event?.preventDefault();
    submission("open", "Der Browser ließ sich nicht öffnen.", async () => {
      const { url } = issueLink(draft, parts, await refresh());
      await openIssue(url);
      settle("opened", url);
      return null;
    });
  }

  function send() {
    submission("send", "Die Meldung ließ sich nicht senden.", async () => {
      const earlier = stored?.tried ?? null;
      const current = text(await refresh());
      store().update(id, { tried: current });
      store().setSending(id);
      try {
        const { url, foundEarlier } = await sendIssue({ id: stored?.submission ?? id, kind: draft.kind, text: current, earlier });
        if (!url) return { tone: "error", text: UNCLEAR };
        settle("sent", url);
        return foundEarlier ? { tone: "info", text: EARLIER } : null;
      } catch (reason) {
        store().update(id, { tried: earlier });
        throw reason;
      } finally {
        store().setSending(null);
      }
    });
  }

  const copyText = () => void run("copy", "Kopieren ging nicht. Speichere die Meldung als Datei.", async () => {
    await copyToClipboard(markdown());
    return { tone: "info", text: COPIED };
  });

  const copyScreenshot = () => void run("copy", "Das Bild ließ sich nicht kopieren.", async () => {
    if (screenshot) await copyImage(screenshot);
    return { tone: "info", text: "Bild kopiert." };
  });

  const save = () => void run("save", "Die Meldung wurde nicht gespeichert.", async () => {
    const saved = await saveReport(`${await markdown()}\n`, screenshot);
    return saved ? { tone: "info", text: "Als Datei gespeichert." } : null;
  });

  function toggleScreenshot() {
    if (screenshot) { store().setScreenshot(id, null); return; }
    void run("capture", "Das Bild der App ließ sich nicht erstellen.", async () => {
      store().setScreenshot(id, await captureApp(await refresh()));
      return null;
    });
  }

  function editPart(part: ReportPartId, patch: Partial<ReportPart>) {
    store().setParts(id, parts.map((entry) => entry.id === part ? { ...entry, ...patch } : entry));
  }

  return {
    draft, parts, body: () => text().body, screenshot, finished, pending, namesUnknown, notice, task,
    state: stored?.state ?? "editing",
    url: stored?.url ?? null,
    isShortened: () => issueLink(draft, parts, redact).shortened,
    cliReady: cli.data === true,
    edit: (patch: Partial<FeedbackDraft>) => { setNotice(null); store().edit(id, patch); },
    editAgain: () => store().update(id, { state: "editing" }),
    reopen: () => { if (stored?.url) void run("open", "Der Browser ließ sich nicht öffnen.", async () => { await openIssue(stored.url ?? ""); return null; }); },
    discard: () => { store().remove(id); finish.current("discarded", null); },
    editPart, toggleScreenshot, open, send, copyText, copyScreenshot, save,
  };
}
