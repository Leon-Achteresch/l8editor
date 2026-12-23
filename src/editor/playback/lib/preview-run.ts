import { createAudioClock } from "./audio-clock";
import { createFrameLoader } from "./frame-loader";
import { playFrames } from "./frame-player";
import { framePresenter } from "./frame-presenter";
import { frameRanges } from "./frame-ranges";
import { playableSettings } from "./playable-settings";
import { msUntilPlaythrough } from "./playthrough";
import { setPlaybackPriority } from "./playback-priority";
import { audioRouted, previewAudioContext } from "./preview-audio-context";
import { PREVIEW_LOADED_BYTES, PREVIEW_MAX_SLOTS, PREVIEW_MIN_SLOTS } from "./preview-limits";
import { previewFrameAtTick, previewFrames } from "./preview-plan";
import { openPreviewSession } from "./preview-session";
import { openSharedFrames } from "./shared-frames";
import { createSilentClock } from "./silent-clock";
import type { FramePlayer } from "../types/frame-player";
import type { MediaClock } from "../types/media-clock";
import type { PreviewRun, PreviewRunOptions, PreviewSettings } from "../types/preview";
import type { PreviewSession } from "../types/preview-session";

const REPORT_INTERVAL_MS = 100;
const PRELOADED_FRAMES = 3;
const SAME_SPEED = 0.01;

function ticksPerPass({ loop, plan }: Pick<PreviewSettings, "loop" | "plan">) {
  return loop ? previewFrames({ loop, plan }).length : Math.floor((plan.end - plan.first) / plan.step) + 1;
}

async function chooseClock({ target }: PreviewRunOptions, settings: PreviewSettings, session: PreviewSession, onError: (error: unknown) => void): Promise<MediaClock> {
  if (!settings.includeAudio || Math.abs(settings.plan.fps - target.frameRate) > SAME_SPEED) return createSilentClock();
  const context = previewAudioContext();
  if (!context) return createSilentClock();
  await audioRouted();
  const audio = createAudioClock({ context, settings, frameRate: target.frameRate, read: session.readAudio, onError });
  return await audio.preload() ? audio : createSilentClock();
}

export async function startPreview(options: PreviewRunOptions): Promise<PreviewRun> {
  const { target, canvas, clock, signal } = options;
  let settings = options.settings;
  let player: FramePlayer | null = null;
  let shortened: PreviewSettings | null = null;
  let stopped = false;
  let started = false;
  let playing = false;
  let starting = false;
  let reportedAt = -Infinity;
  let reportedEnd = false;
  let advance = () => {};
  let sound: Promise<MediaClock> | null = null;
  const fail = (error: unknown) => { if (!stopped) options.onError(error); };

  const session = await openPreviewSession({ ...target, settings, signal, onProgress: () => advance(), onFailed: fail });
  const frameBytes = session.width * session.height * 4;
  const slots = Math.min(PREVIEW_MAX_SLOTS, Math.max(PREVIEW_MIN_SLOTS, Math.floor(PREVIEW_LOADED_BYTES / frameBytes)));
  const memory = await openSharedFrames(slots * frameBytes);
  signal.throwIfAborted();
  const loader = createFrameLoader({ frameBytes, slots, memory, read: session.readFrame, onLoad: () => advance(), onError: fail });
  const presenter = framePresenter(canvas, session.width, session.height);

  const upcoming = (count: number) => player?.upcoming(count)
    ?? Array.from({ length: count }, (_, tick) => previewFrameAtTick(settings, tick)).filter((frame) => frame !== null);

  const report = (waitMs: number, now: number) => {
    if (reportedEnd || (now - reportedAt < REPORT_INTERVAL_MS && !session.finished)) return;
    reportedAt = now;
    reportedEnd = session.finished;
    options.onCached(frameRanges(session.ready));
    const planned = previewFrames(settings);
    options.onProgress({ share: planned.filter((frame) => session.ready.has(frame)).length / planned.length, waitMs: Number.isFinite(waitMs) ? waitMs : null });
  };

  const dropSound = () => {
    void sound?.then((unused) => { unused.stop(); }, () => {});
    sound = null;
  };
  const prepareSound = () => sound ??= chooseClock(options, settings, session, fail);

  const begin = async () => {
    if (!player) {
      starting = true;
      const media = await prepareSound();
      starting = false;
      if (stopped) { media.stop(); return; }
      start(media);
    }
    playing = true;
    options.onPhase("playing");
    player?.resume();
  };

  const start = (media: MediaClock) => {
    started = true;
    setPlaybackPriority(true);
    player = playFrames({ settings, frameRate: target.frameRate, canvas, ready: session.ready, loader, presenter, media, clock,
      onStall: () => { playing = false; options.onPhase("buffering"); advance(); },
      onEnd: options.onEnd, onError: fail });
  };

  advance = () => {
    if (stopped || starting) return;
    const now = performance.now();
    if (session.truncated && !player && !session.ready.has(settings.plan.first)) { fail(new Error("Der Vorschauspeicher ist voll. Bitte eine kleinere Auflösung wählen.")); return; }
    if (session.truncated && !shortened) {
      shortened = playableSettings(settings, session.ready);
      options.onTruncated(ticksPerPass(shortened) * shortened.plan.step / shortened.plan.fps);
    }
    const next = player?.upcoming(1).at(0);
    const resuming = shortened !== null && next !== undefined && session.ready.has(next);
    if (shortened && settings !== shortened && !playing && !resuming) {
      if (player && !settings.loop) { options.onEnd(); return; }
      if (player) { player.stop(); player = null; sound = null; }
      else dropSound();
      settings = shortened;
    }
    if (playing) { report(0, now); return; }
    const order = upcoming(ticksPerPass(settings));
    const waitMs = resuming ? 0 : msUntilPlaythrough({ order, ready: session.ready, framesPerSecond: session.rate.perSecond(now),
      playedPerSecond: settings.plan.fps / settings.plan.step, workers: session.workers });
    report(waitMs, now);
    const first = order.slice(0, PRELOADED_FRAMES).filter((frame) => !resuming || session.ready.has(frame));
    loader.want(order.slice(0, slots).filter((frame) => session.ready.has(frame)));
    if (waitMs <= 0 && first.every((frame) => loader.get(frame))) void begin().catch(fail);
  };
  if (!session.truncated) prepareSound().catch(fail);
  advance();

  return {
    frame: () => player?.frame ?? settings.plan.first,
    started: () => started,
    stop() {
      if (stopped) return;
      stopped = true;
      if (started) setPlaybackPriority(false);
      if (player) player.stop();
      else dropSound();
      loader.dispose();
      options.onCached(frameRanges(session.ready));
    },
  };
}
