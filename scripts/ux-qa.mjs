// Disposable engine session: run with the preview-benchmark example, never a user's project.
import { createElement } from "react";
import { runPlaybackQa } from "./qa/playback.mjs";
import { runWorkspaceQa } from "./qa/workspace.mjs";
import { useUiStore } from "../src/stores/ui-store";
import { trackingBatch } from "../src/editor/viewer/lib/tracking";
import { runFrameFailureQa } from "./qa/frame-failure.mjs";
import { runVectorQa } from "./qa/vectors.mjs";
import { runSmallTextQa } from "./qa/small-text.mjs";
import { runViewStateQa } from "./qa/view-state.mjs";
import { runRulerQa } from "./qa/ruler.mjs";
import { runKeyframeDensityQa } from "./qa/keyframe-density.mjs";
import { runTrackingCancelQa } from "./qa/tracking-cancel.mjs";
import { runPathInputQa } from "./qa/path-input.mjs";
import { runGradientQa } from "./qa/gradient.mjs";
import { runAudioQa } from "./qa/audio.mjs";
import { runJobsQa } from "./qa/jobs.mjs";
import { runIntegrityQa } from "./qa/integrity.mjs";
import { runContrastQa } from "./qa/contrast.mjs";
import { runStartQa } from "./qa/start.mjs";
import { runRenderQueueQa } from "./qa/render-queue.mjs";
import { prepareProjectUsage, runProjectUsageQa } from "./qa/project-usage.mjs";
import { prepareCompositionVariant, runCompositionVariantQa } from "./qa/composition-variant.mjs";
import { runNavigationQa } from "./qa/navigation.mjs";
import { runLayoutQa } from "./qa/layout.mjs";
import { runPropertiesQa } from "./qa/properties.mjs";
import { prepareTransitions, runTransitionsQa } from "./qa/transitions.mjs";
import { runScene3dQa } from "./qa/scene3d.mjs";
import { runCreationQa } from "./qa/creation.mjs";
import { runDraftQa } from "./qa/drafts.mjs";
import { isOwnedPath, UNWRITABLE_FOLDER } from "./qa/environment.mjs";
import { propertyLabel } from "../src/editor/inspector/lib/property-labels";
import { viewerPixelReport } from "./qa/viewer-pixels.mjs";
import { createRoot } from "react-dom/client";
import { NativeShellProvider } from "../src/features/desktop/native-shell-provider";
import { DesktopProvider } from "../src/features/desktop/desktop-provider";
import { emitTo, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { dispatchDesktopCommand } from "../src/features/desktop/lib/editor-commands";
import { RouterProvider } from "@tanstack/react-router";
import { createAppRouter } from "../src/router";
import { QueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { AppProviders } from "../src/providers/app-providers";
import { MotionProvider } from "../src/providers/motion-provider";
import { AppShell } from "../src/features/shell/app-shell";
import { ProjectThumbnail } from "../src/editor/project/ProjectThumbnail";
import { Editor } from "../src/editor/Editor";
import { EXPORT_FORMATS } from "../src/editor/export/lib/export-settings";
import { engineCall } from "../src/editor/lib/engine";
import { RECENT_PROJECTS_KEY } from "../src/editor/overview/lib/recent-projects";
import "../src/App.css";

const results = [];
let originalPreview = null;
let originalPlaybackPresets = [];
const originalUiTheme = useUiStore.getState().theme;
const originalStorage = ["l8editor:effect-library", RECENT_PROJECTS_KEY, "l8editor:ui", ...["columns", "rows", "stage"].map(part=>`react-resizable-panels:l8-editor-layout-${part}`)].map((key) => [key, localStorage.getItem(key)]);
async function restorePreview() {
  useUiStore.getState().setTheme(originalUiTheme);
  for (const preset of originalPlaybackPresets) {
    const { shortcut, current, plan: _plan, ...values } = preset;
    await engineCall("playback.settings.set", { shortcut, current, values });
  }
  if (originalPreview) await engineCall("playback.settings.set", { shortcut: "spacebar", resolution: originalPreview.resolution, customResolution: originalPreview.customResolution });
  for (const [key, value] of originalStorage) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
}
// Theme check in the held, isolated dense-keyframe fixture; F8 restores its captured preference.
window.addEventListener("keydown",(event)=>{
  if (event.key!=="F7" || !event.ctrlKey || !event.altKey || !event.shiftKey || new URLSearchParams(location.search).get("scope")!=="keyframe-density") return;
  event.preventDefault();event.stopImmediatePropagation();
  const theme=useUiStore.getState().theme==="dark"?"light":"dark";
  useUiStore.getState().setTheme(theme);
  void invoke("benchmark_progress",{result:{keyframeTheme:theme}});
},true);
// Restore test preferences after manual native-dialog checks in a held session.
window.addEventListener("keydown", (event) => {
  if (event.key !== "F8" || !event.ctrlKey || !event.altKey || !event.shiftKey) return;
  event.preventDefault(); event.stopImmediatePropagation();
  void restorePreview().then(() => invoke("benchmark_progress", { result: { preferencesRestored: true } }));
}, true);
window.addEventListener("keydown", (event) => {
  if (!event.ctrlKey || !event.altKey || !event.shiftKey || !["F9", "F10"].includes(event.key)) return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (event.key === "F10") { void getCurrentWindow().close(); return; }
  void engineCall("l8.snapshot").then(async (snapshot) => invoke("benchmark_progress", { result: { manualState: { comp: snapshot.comp?.id,time:snapshot.project.time, layers: snapshot.comp?.layers.map((layer) => ({ id: layer.id, name: layer.name, in: layer.in, out: layer.out })), dirty: snapshot.project.dirty, path: snapshot.project.path, viewer:snapshot.viewer,selected:snapshot.project.selectedLayers,tool:document.querySelector('.canvas-viewport')?.dataset.tool,stage:document.querySelector('.canvas-stage')?.getBoundingClientRect().toJSON(),pixels:await viewerPixelReport(snapshot,engineCall) } } }));
}, true);
if (new URLSearchParams(location.search).has("diagnoseAlt")) window.addEventListener("keydown", (event) => {
  if (event.code !== "KeyN" || !event.metaKey || !event.altKey) return;
  queueMicrotask(() => { void invoke("benchmark_progress", {result:{altKeyEvent:{key:event.key,code:event.code,composing:event.isComposing,prevented:event.defaultPrevented,ctrl:event.ctrlKey,meta:event.metaKey,alt:event.altKey}}}); });
}, true);
const assert = (condition, message) => { if (!condition) throw new Error(message); };
function nextUiCheck() {
  return new Promise((resolve) => {
    const timer = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 50);
    const frame = requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
  });
}
async function until(check, timeout = 20000) {
  const start = performance.now();
  while (!check()) {
    if (performance.now() - start > timeout) throw new Error(`UX verification timed out: ${String(check)}`);
    await nextUiCheck();
  }
}
async function ready() {
  await nextUiCheck();
  await until(() => document.querySelector('.editor[aria-busy="false"]'));
  assert(!document.querySelector(".editor-error"), document.querySelector(".editor-error")?.textContent);
}
function button(name) {
  const target = [...document.querySelectorAll("button")].find((item) => {
    const label = item.getAttribute("aria-label");
    const content = item.cloneNode(true);
    content.querySelectorAll('[aria-hidden="true"],[hidden]').forEach((node) => node.remove());
    return (label ?? content.textContent).trim() === name && !item.closest('[hidden], [inert]');
  });
  assert(target && !target.disabled, `Missing control: ${name}`);
  return target;
}
function openEffectsTab() {
  click([...document.querySelectorAll('.library-panel [role="tab"]')].find((tab) => tab.textContent === "Effekte"));
}
function click(target) {
  assert(target && !target.disabled, "Control is missing or disabled");
  target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerType: "mouse", ctrlKey: false }));
  target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, pointerType: "mouse" }));
  target.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
  target.click();
}
function input(target, value) {
  // QA callers specify timeline time in seconds; the native control stores integer frames.
  if (target.dataset.timeFrameRate) value = String(Math.round(Number(value) * Number(target.dataset.timeFrameRate)));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(target, value);
  target.dispatchEvent(new Event("input", { bubbles: true }));
}
async function paletteCommand(id, label) {
  await until(() => !document.querySelector('[role="menu"]'));
  click(button("Befehle suchen …"));
  await until(() => document.querySelector('.command-palette-input'));
  input(document.querySelector('.command-palette-input'), id);
  const option = () => [...document.querySelectorAll('[role="option"]')].find((item) => item.textContent.trim().startsWith(label));
  await until(() => option() && option().getAttribute("aria-disabled") !== "true");
  click(option());
  await until(() => !document.querySelector('.command-palette-layer:not([inert]) .command-palette'));
}
async function purplePixelsAt(time) {
  const frame = await engineCall("l8.frame", { time, maxSide: 64 });
  const picture = new Image();
  picture.src = frame.src;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = picture.naturalWidth; canvas.height = picture.naturalHeight;
  const context = canvas.getContext("2d");
  assert(context, "PNG verification canvas unavailable");
  context.drawImage(picture, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] && pixels[index + 2] > pixels[index] + 32 && pixels[index + 2] > pixels[index + 1] + 32) count += 1;
  }
  return count;
}
async function record(name, check) {
  try { await check(); } catch (error) { throw new Error(`${name}: ${error}`, { cause: error }); }
  results.push(name);
  await invoke("benchmark_progress", { result: { check: name, passed: true } });
}
function timelineCutActive() {
  return document.querySelector(".layer-timeline")?.dataset.cutMode === "true";
}
async function selectCanvasTool(title) {
  click(button("Werkzeuge"));
  const choice = () => Array.from(document.querySelectorAll('.canvas-tool-menu [role="menuitemradio"]'))
    .find(item => item.getAttribute("aria-label") === title);
  await until(choice);
  click(choice());
  await until(() => !document.querySelector(".canvas-tool-menu"));
}
async function checkTimelineToolKeys() {
    document.activeElement?.blur();
    const press = (key) => {
      const target = document.activeElement ?? document;
      target.dispatchEvent(new KeyboardEvent("keydown", { key, code: key === "Escape" ? key : `Key${key.toUpperCase()}`, bubbles: true }));
      target.dispatchEvent(new KeyboardEvent("keyup", { key, code: key === "Escape" ? key : `Key${key.toUpperCase()}`, bubbles: true }));
    };
    press("c");
    await until(() => timelineCutActive());
    press("v");
    await until(() => !timelineCutActive());
    press("c");
    await until(() => timelineCutActive());
    press("Escape");
    await until(() => !timelineCutActive());
    const name = document.querySelector('input[aria-label="Ebenen suchen"]');
    name.focus();
    press("c");
    await nextUiCheck();
    assert(!timelineCutActive(), "Typing changed the timeline tool");
    name.blur();
}
try {
  if (new URLSearchParams(location.search).has("inventory")) {
    const commands = await engineCall("command.list", { schemas: true });
    assert(Array.isArray(commands) && commands.every((command) => typeof command.id === "string" && command.schema), "Runtime command inventory is invalid");
    await invoke("benchmark_result", { result: { suite: "command-inventory", commands } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "native") {
    await listen("desktop:action", ({ payload }) => { void invoke("benchmark_progress", { result: { nativeAction: payload } }); });
  }
  await engineCall("file.newProject");
  if (new URLSearchParams(location.search).get("scope") !== "start") {
    await engineCall("comp.new", ["export", "playback", "queue"].includes(new URLSearchParams(location.search).get("scope"))
      ? { name: "UX verification", width: 128, height: 72, duration: 0.2, frameRate: 10 }
      : { name: "UX verification", width: 640, height: 360, duration: 5, frameRate: 30 });
    await engineCall("layer.newText", { text: "Title", size: 60 });
  } else localStorage.removeItem(RECENT_PROJECTS_KEY);
  if (new URLSearchParams(location.search).get("scope") === "project-usage") await prepareProjectUsage(engineCall);
  if (new URLSearchParams(location.search).get("scope") === "track-drop") {
    const layer = (await engineCall("l8.snapshot")).layer.id;
    await engineCall("layer.timing", { layers: [layer], out: 2.3 });
    // Changing the composition rate leaves existing material at its original length.
    await engineCall("comp.settings", { frameRate: 24 });
    await engineCall("comp.setTimelineTracks", { tracks: [
      { id: "original", kind: "video", name: "Original", layers: [layer] },
      { id: "target", kind: "video", name: "Ziel", layers: [] },
    ] });
  }
  if (new URLSearchParams(location.search).get("scope") === "composition-variant") await prepareCompositionVariant(engineCall);
  if (new URLSearchParams(location.search).get("scope") === "transitions") await prepareTransitions(engineCall);
  if (new URLSearchParams(location.search).get("scope") === "small-text") {
    await engineCall("file.newProject");
    await engineCall("comp.new", { name: "Tiny text QA", width: 64, height: 36, duration: 2, frameRate: 30 });
  }
  if (new URLSearchParams(location.search).get("scope") === "ruler") {
    const params = new URLSearchParams(location.search);
    const duration = Number(params.get("duration") ?? 300);
    const frameRate = Number(params.get("rate") ?? 30);
    assert(duration > 0 && duration <= 7200 && frameRate > 0 && frameRate <= 120, "Invalid isolated ruler fixture");
    await engineCall("comp.settings", { duration, frameRate });
  }
  if (new URLSearchParams(location.search).get("scope") === "layout") {
    for(const [part,value] of [["columns","{broken"],["rows",'{"editor-layout-stage":-30,"editor-layout-timeline":130}'],["stage",'{"editor-layout-project":"wide"}']]) localStorage.setItem(`react-resizable-panels:l8-editor-layout-${part}`,value);
  }
  if (new URLSearchParams(location.search).get("scope") === "path-input") {
    await engineCall("layer.newShape",{name:"Path QA",kind:"none"});
    const added=await engineCall("layer.addShapeItem",{kind:"path"});
    await engineCall("layer.addShapeItem",{kind:"fill"});
    await engineCall("prop.set",{path:`${added.path}/path`,value:{t:"Path",v:{vertices:[[-100,-80],[120,-80],[0,110]],in_tangents:[[0,0],[-20,0],[0,-20]],out_tangents:[[20,0],[0,20],[0,0]],closed:true,feather:[{segment:1,t:.3,radius:10,tension:.5}]}}});
  }
  if (new URLSearchParams(location.search).get("scope") === "gradient") {
    await engineCall("layer.newShape",{name:"Gradient QA",kind:"rect",fill:false});
    const added=await engineCall("layer.addShapeItem",{kind:"gfill",group:"contents/group"});
    await engineCall("prop.set",{path:`${added.path}/colors`,value:{t:"Gradient",v:{colors:[[0,[1,0,0,.4]],[1,[0,0,1,1]]],opacities:[[0,.8],[1,1]]}}});
  }
  if (new URLSearchParams(location.search).get("scope") === "properties") {
    for(const [time,value] of [[0,100],[1,60],[2,20]]) await engineCall("prop.addKey",{path:"transform/opacity",time,value,timeBase:"comp"});
    await engineCall("layer.newLight",{name:"QA Light",kind:"Point"});
  }
  if (["library", "effects"].includes(new URLSearchParams(location.search).get("scope"))) {
    const first = (await engineCall("l8.snapshot")).layer.id;
    await engineCall("layer.newText", { text: "Second", size: 60 });
    await engineCall("layer.select", { layers: [first] });
  }
  if (new URLSearchParams(location.search).get("scope") === "native") {
    const snapshot = await engineCall("l8.snapshot");
    await invoke("benchmark_progress", { result: { nativeInitial: { comp: snapshot.comp?.id, layers: snapshot.comp?.layers.length } } });
  }
  if (new URLSearchParams(location.search).get("scope") === "keyframe-density") {
    const title=(await engineCall("l8.snapshot")).layer.id;
    const fixture=new URLSearchParams(location.search).get("fixture");
    assert(isOwnedPath(fixture),"Owned keyframe video required");
    await engineCall("comp.settings",{duration:300});
    await engineCall("file.import",{paths:[fixture],addToComp:true});
    await engineCall("layer.select",{layers:[title]});
    const state=await engineCall("l8.snapshot"),source=state.viewer.find(layer=>layer.id!==title),target=state.viewer.find(layer=>layer.id===title);
    const point=source.quad.reduce((total,corner)=>[total[0]+corner[0]/4,total[1]+corner[1]/4],[0,0]);
    await engineCall("engine.batch",trackingBatch(state.comp.id,0,300-1/state.comp.frameRate,{source,target,point},32));
  }
  if (new URLSearchParams(location.search).get("scope") === "tracking-cancel") {
    const title=(await engineCall("l8.snapshot")).layer.id;
    const fixture=new URLSearchParams(location.search).get("fixture");
    assert(isOwnedPath(fixture),"Owned cancellation video required");
    await engineCall("comp.settings",{duration:300});
    await engineCall("file.import",{paths:[fixture],addToComp:true});
    await engineCall("layer.select",{layers:[title]});
  }
  if (new URLSearchParams(location.search).get("scope") === "tracking") {
    const title = (await engineCall("l8.snapshot")).layer.id;
    const fixture = new URLSearchParams(location.search).get("fixture");
    assert(isOwnedPath(fixture), "Owned video fixture required");
    await engineCall("file.import", { paths: [fixture], addToComp: true });
    await engineCall("layer.select", { layers: [title] });
  }
  if (new URLSearchParams(location.search).get("scope") === "export") {
    const main = (await engineCall("l8.snapshot")).comp.id;
    await engineCall("comp.new", { name:"Alternative",width:64,height:64,duration:0.1,frameRate:10 });
    await engineCall("layer.newSolid", { color:"#3366ff" });
    await engineCall("comp.open", { comp:main });
    const folder = new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder), "Owned export folder required");
    await engineCall("file.import", { paths:[`${folder}/QA_Protected_h264.mp4`],addToComp:false });
  }
  if (new URLSearchParams(location.search).get("scope") === "project") {
    const folder = new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder), "Owned project folder required");
    const first = await engineCall("l8.snapshot");
    await engineCall("file.save", { path:`${folder}/Context A.ecproj` });
    await engineCall("file.newProject");
    await engineCall("comp.new", { name:"UX verification",width:640,height:360,duration:5,frameRate:30 });
    await engineCall("layer.newText", { text:"Other project",size:60 });
    await engineCall("file.save", { path:`${folder}/Context B.ecproj` });
    assert((await engineCall("l8.snapshot")).comp.id === first.comp.id, "Project fixture must reuse composition IDs");
    await engineCall("file.open", { path:`${folder}/Context A.ecproj` });
  }
  if (new URLSearchParams(location.search).get("scope") === "workspace") {
    const folder = new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder), "Owned workspace folder required");
    await engineCall("layer.setTransform", {prop:"position",value:[160,180,0]});
    await engineCall("layer.newText", {text:"Second Ü",size:30,position:[320,180]});
    await engineCall("layer.newText", {text:"Third",size:30,position:[480,180]});
    await engineCall("file.import", {paths:[`${folder}/exports/QA_Audio_wav.wav`],addToComp:true});
    if (new URLSearchParams(location.search).has("hitOnly")) {
      const title=(await engineCall("l8.snapshot")).comp.layers.find((layer)=>layer.name==="Title").id;
      const end=new URLSearchParams(location.search).get("edge")==="end";
      await engineCall("layer.timing",{layers:[title],in:end?5-1/30:0,out:end?5:1/30});
    }
    await engineCall("file.save", {path:`${folder}/Workspace.ecproj`});
  }
  if (["drafts", "safety", "account-menu"].includes(new URLSearchParams(location.search).get("scope"))) {
    const folder=new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder),"Owned draft project folder required");
    await engineCall("file.save",{path:`${folder}/Drafts.ecproj`});
  }
  if (new URLSearchParams(location.search).get("scope") === "audio") {
    const folder=new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder),"Owned audio fixture folder required");
    const main=(await engineCall("l8.snapshot")).comp.id;
    await engineCall("file.import",{paths:[`${folder}/native-dialogs/Überprüfung α.png`,`${folder}/native-dialogs/QA audio.wav`,`${folder}/Tracking fixture.mp4`],addToComp:true});
    const nested=await engineCall("comp.new",{name:"Audio nested",width:64,height:36,duration:1,frameRate:30});
    await engineCall("comp.open",{comp:main});
    await engineCall("layer.addItem",{item:nested.comp});
  }
  if (new URLSearchParams(location.search).get("scope") === "file-dialogs") {
    const folder=new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder),"Owned native dialog folder required");
    await engineCall("file.save",{path:`${folder}/Original.ecproj`});
    await engineCall("prop.set",{path:"transform/opacity",value:17});
    await engineCall("file.saveAs",{path:`${folder}/Bestehend.ecproj`});
    await engineCall("file.open",{path:`${folder}/Original.ecproj`});
  }
  if (new URLSearchParams(location.search).get("scope") === "view-state") {
    const folder = new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder), "Owned view-state folder required");
    await engineCall("file.save", { path: `${folder}/View State A.ecproj` });
    await engineCall("file.newProject");
    await engineCall("comp.new", { name: "Other Main", width: 640, height: 360, duration: 5, frameRate: 30 });
    await engineCall("layer.newText", { text: "Other project", size: 60 });
    await engineCall("file.save", { path: `${folder}/View State B.ecproj` });
    await engineCall("file.open", { path: `${folder}/View State A.ecproj` });
  }
  originalPreview = await engineCall("playback.settings.get", { shortcut: "spacebar" });
  if (["playback", "creation"].includes(new URLSearchParams(location.search).get("scope"))) {
    originalPlaybackPresets = await Promise.all(["spacebar","shiftSpacebar","numpad0","shiftNumpad0","altNumpad0"].map((shortcut) => engineCall("playback.settings.get", {shortcut})));
    await engineCall("comp.settings", {duration:0.6});
    for (const shortcut of ["spacebar","shiftSpacebar","numpad0","shiftNumpad0","altNumpad0"]) await engineCall("playback.settings.set", {shortcut,loop:true,range:"entireDuration",playFrom:"rangeStart",resolution:"full",moveTimeToPreviewTime:true});
  }
  if (new URLSearchParams(location.search).get("scope") && ["overview", "files"].includes(new URLSearchParams(location.search).get("scope"))) {
    const path = new URLSearchParams(location.search).get("project");
    assert(isOwnedPath(path), "Owned temporary project path required");
    await engineCall("file.save", { path });
    localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify([{ path: `${path}.missing`, openedAt: 1 }]));
  }
  const queryClient = new QueryClient();
  const nativeScope = new URLSearchParams(location.search).get("scope") === "native";
  const desktopScope = nativeScope || ["drafts", "layout", "safety", "navigation", "start", "jobs", "file-dialogs", "audio", "view-state"].includes(new URLSearchParams(location.search).get("scope"));
  const routeScope = desktopScope || ["routes", "contrast", "integrity", "keyframe-density", "ruler", "small-text"].includes(new URLSearchParams(location.search).get("scope"));
  const router = routeScope ? createAppRouter(queryClient) : null;
  if (router) await router.load();
  const content = router ? createElement(RouterProvider, { router }) : createElement(AppShell, null, createElement(Editor));
  const editorRoot = createRoot(document.getElementById("root"));
  editorRoot.render(createElement(MotionProvider, null,
    createElement(AppProviders, { queryClient }, desktopScope ? createElement(NativeShellProvider, null, createElement(DesktopProvider, null, content)) : content)));
  if (new URLSearchParams(location.search).get("scope") === "start") {
    await ready();
    await runStartQa({engineCall,button,click,input,ready,until,nextUiCheck,record,paletteCommand});
    await restorePreview();
    await invoke("benchmark_progress",{result:{startReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") !== "small-text") await until(() => document.querySelector('.layer-name'));
  await ready();
  if (new URLSearchParams(location.search).get("scope") === "composition-variant") {
    await runCompositionVariantQa({ engineCall, button, click, input, ready, until, record });
    await restorePreview();
    await invoke("benchmark_result", { result: { suite: "composition-variant", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "project-usage") {
    await runProjectUsageQa({ engineCall, button, click, input, ready, until, record });
    await restorePreview();
    await invoke("benchmark_result", { result: { suite: "project-usage", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "track-drop") {
    await record("moving a clip to the last fitting frame after a rate change preserves length and undoes atomically", async () => {
      const before = await engineCall("l8.snapshot");
      const original = before.comp.layers[0];
      assert(Math.abs(original.out - 2.3) < 1e-6 && before.comp.frameRate === 24, "Mixed-rate fixture lost its clip duration");
      click(button("Spuren"));
      await until(() => document.querySelector(".timeline-track-clip:enabled"));
      const clip = document.querySelector(".timeline-track-clip");
      const target = document.querySelector('.timeline-track[aria-label="V1 Ziel"] .timeline-track-clips');
      const dataTransfer = new DataTransfer();
      clip.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, clientX: clip.getBoundingClientRect().left, dataTransfer }));
      assert(dataTransfer.getData("application/x-l8-clip") === String(original.id), "Clip drag did not start");
      target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, clientX: target.getBoundingClientRect().right - 1, dataTransfer }));
      await ready();
      const after = await engineCall("l8.snapshot");
      const moved = after.comp.layers[0];
      assert(Math.abs(moved.in - 64 / 24) < 1e-6 && Math.abs((moved.out - moved.in) - (original.out - original.in)) < 1e-6, "Drop missed the last fitting frame or changed the clip length");
      assert(after.comp.timelineTracks.find(track => track.id === "target").layers.includes(original.id), "Clip did not move to destination track");
      click(button("Rückgängig")); await ready();
      assert(JSON.stringify((await engineCall("l8.snapshot")).comp) === JSON.stringify(before.comp), "Undo did not restore timing and assignment together");
    });
    await restorePreview();
    await invoke("benchmark_result", { result: { suite: "track-drop", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "frame-failure") {
    await runFrameFailureQa({ engineCall, record, until, invoke, restorePreview });
    await restorePreview();
    await invoke("benchmark_progress", { result: { frameFailureReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "vectors") {
    await runVectorQa({ engineCall, button, click, input, ready, until, nextUiCheck, record });
    await restorePreview();
    await invoke("benchmark_progress", { result: { vectorReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "small-text") {
    await runSmallTextQa({ engineCall, button, click, ready, until, nextUiCheck, record });
    await restorePreview();
    await invoke("benchmark_progress", { result: { smallTextReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "view-state") {
    await runViewStateQa({ engineCall, dispatchDesktopCommand, button, click, input, ready, until, nextUiCheck, record });
    if (new URLSearchParams(location.search).has("folderPicker")) {
      click(button("Export")); await until(() => document.querySelector('.export-dialog'));
      await invoke("benchmark_progress", { result: { nativeFolderReady: true, checks: results } });
      await new Promise(() => {});
    }
    await restorePreview();
    await invoke("benchmark_progress", { result: { viewStateReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "ruler") {
    await runRulerQa({ engineCall, input, ready, until, nextUiCheck, record, invoke });
    await restorePreview();
    await invoke("benchmark_progress", { result: { rulerReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "keyframe-density") {
    await runKeyframeDensityQa({engineCall,invoke,record,button,click,input,ready,until,nextUiCheck});
    await restorePreview();
    await invoke("benchmark_progress",{result:{keyframeDensityReady:true,checks:results}});
    await new Promise(()=>{});
  }
  if (new URLSearchParams(location.search).get("scope") === "tracking-cancel") {
    await runTrackingCancelQa({engineCall,button,click,input,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{trackingCancelReady:true,checks:results}});
    await new Promise(()=>{});
  }
  if (new URLSearchParams(location.search).get("scope") === "path-input") {
    await runPathInputQa({engineCall,button,click,input,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{pathReady:true,checks:results}});
    await new Promise(()=>{});
  }
  if (new URLSearchParams(location.search).get("scope") === "gradient") {
    await runGradientQa({engineCall,button,click,input,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{gradientReady:true,checks:results}});
    await new Promise(()=>{});
  }
  if (new URLSearchParams(location.search).get("scope") === "audio") {
    await runAudioQa({engineCall,button,click,ready,until,record,report:async result=>invoke("benchmark_progress",{result})});
    await restorePreview();
    await invoke("benchmark_progress",{result:{audioReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "file-dialogs") {
    await restorePreview();
    await invoke("benchmark_progress",{result:{nativeFilesReady:true,path:(await engineCall("l8.snapshot")).project.path}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "jobs") {
    await runJobsQa({engineCall,button,click,input,ready,until,nextUiCheck,record,paletteCommand,report:async result=>invoke("benchmark_progress",{result})});
    await restorePreview();
    await invoke("benchmark_progress",{result:{jobsReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "integrity") {
    await runIntegrityQa({engineCall,button,click,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{integrityReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "contrast") {
    await runContrastQa({setTheme:useUiStore.getState().setTheme,until,nextUiCheck,report:async result=>invoke("benchmark_progress",{result})});
    await restorePreview();
    await invoke("benchmark_progress",{result:{contrastReady:true}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "queue") {
    await runRenderQueueQa({engineCall,button,click,input,ready,until,nextUiCheck,record});
    await restorePreview();
    if (new URLSearchParams(location.search).get("show") === "completed") {
      click(document.querySelector('.render-queue-panel button[aria-haspopup="menu"][aria-label^="Renderauftrag "]'));
      await until(()=>document.querySelector('[role="menu"]'));
    }
    await invoke("benchmark_progress",{result:{queueReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "navigation") {
    await runNavigationQa({engineCall,button,click,input,ready,until,nextUiCheck,record,paletteCommand,currentWindow:getCurrentWindow()});
    await restorePreview();
    if (new URLSearchParams(location.search).get("show") === "unknown") location.hash = "/qa-unknown-route";
    await invoke("benchmark_progress",{result:{navigationReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "safety") {
    await restorePreview();
    await invoke("benchmark_progress",{result:{safetyReady:true,path:(await engineCall("l8.snapshot")).project.path}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "layout") {
    await runLayoutQa({engineCall,button,click,input,ready,until,nextUiCheck,record,report:async result=>invoke("benchmark_progress",{result})});
    await restorePreview();
    await invoke("benchmark_progress",{result:{layoutReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "transitions") {
    await runTransitionsQa({engineCall,button,click,ready,until,nextUiCheck,record,openEffectsTab});
    await restorePreview();
    await invoke("benchmark_progress",{result:{transitionsReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "scene3d") {
    await runScene3dQa({engineCall,button,click,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{scene3dReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "properties") {
    await runPropertiesQa({engineCall,button,click,input,ready,until,nextUiCheck,record,paletteCommand});
    await restorePreview();
    await invoke("benchmark_progress",{result:{propertiesReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "creation") {
    await runCreationQa({engineCall,button,click,input,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{creationReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "drafts") {
    await runDraftQa({engineCall,emitTo,input,button,click,ready,until,nextUiCheck,record});
    await restorePreview();
    await invoke("benchmark_progress",{result:{draftsReady:true,checks:results}});
    await new Promise(() => {});
  }
  if (nativeScope) {
    await record("native IPC actions reach the active editor and support undo and redo", async () => {
      document.activeElement?.blur();
      await emitTo("main", "desktop:action", "edit.undo");
      await until(() => document.querySelectorAll('.layer-timeline-row').length === 0);
      await emitTo("main", "desktop:action", "edit.redo");
      await until(() => document.querySelectorAll('.layer-timeline-row').length === 1);
      await ready();
    });
    await record("native IPC undo respects modal dialogs and trim-slider keyboard history", async () => {
      const before = await engineCall("l8.snapshot");
      click(button("Addons"));
      await until(() => document.querySelector('.addons-dialog'));
      document.querySelector('.addons-dialog button').focus();
      await emitTo("main", "desktop:action", "edit.undo");
      await nextUiCheck();
      assert((await engineCall("l8.snapshot")).comp.layers.length === before.comp.layers.length, "Native undo mutated the project behind the addon dialog");
      (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await nextUiCheck();
      const closing = document.querySelector('.addons-dialog');
      await invoke("benchmark_progress", { result: { nativeDialogExit: { state: closing?.getAttribute("data-state"), opacity: closing && getComputedStyle(closing).opacity, focus: document.hasFocus(), tooltip: Boolean(document.querySelector('[role="tooltip"]')) } } });
      await until(() => !document.querySelector('.addons-dialog'));
      const handle = document.querySelector('[role="slider"][aria-label="Title Anfang"]');
      handle.focus();
      handle.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      handle.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));
      await until(() => Number(handle.getAttribute("aria-valuenow")) > 0);
      await ready();
      const shortcutState = await engineCall("l8.editorState", { bindings: true });
      await invoke("benchmark_progress", { result: { nativeTrimShortcut: { platform: navigator.platform, agent: navigator.userAgent, focused: document.activeElement?.getAttribute("aria-label"), connected: handle.isConnected, bindings: shortcutState.bindings.commands.filter((binding) => binding.command === "edit.undo"), enabled: shortcutState.commands.find((command) => command.id === "edit.undo")?.enabled } } });
      const mac = navigator.platform.includes("Mac");
      handle.dispatchEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyZ", metaKey: mac, ctrlKey: !mac, bubbles: true }));
      handle.dispatchEvent(new KeyboardEvent("keyup", { key: "z", code: "KeyZ", metaKey: mac, ctrlKey: !mac, bubbles: true }));
      await until(() => Number(handle.getAttribute("aria-valuenow")) === 0);
      await ready();
    });
    const copy = new URLSearchParams(location.search).get("copy");
    if (copy) {
      await engineCall("file.saveCopyAsXml", { path: copy });
      await invoke("benchmark_progress", { result: { nativeXmlCopy: copy } });
    }
    await restorePreview();
    await invoke("benchmark_progress", { result: { nativeShellReady: true } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "workspace") {
    await runWorkspaceQa({ engineCall,button,click,input,ready,until,nextUiCheck,record,hitOnly:new URLSearchParams(location.search).has("hitOnly") });
    await restorePreview();
    const snapshot = await engineCall("l8.snapshot");
    await invoke("benchmark_progress", {result:{ workspaceReady:true,checks:results,viewer:snapshot.viewer,stage:document.querySelector('.canvas-stage').getBoundingClientRect().toJSON() }});
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "playback") {
    await runPlaybackQa({ engineCall,button,click,input,ready,until,nextUiCheck,record });
    await restorePreview();
    await invoke("benchmark_progress", { result:{ playbackReady:true,checks:results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "project") {
    const folder = new URLSearchParams(location.search).get("folder");
    const search = document.querySelector('[aria-label="Projekt durchsuchen"]');
    input(search,"no match from previous project"); await nextUiCheck();
    click(button("Raster")); await nextUiCheck();
    const stage = document.querySelector('.canvas-stage');
    click(button("Export")); await until(() => document.querySelector('.export-dialog'));
    input(document.querySelector('[aria-label="Export Dateiname"]'),"Old project export"); await nextUiCheck();
    (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key:"Escape",bubbles:true }));
    await until(() => !document.querySelector('.export-dialog'));
    await record("project switch with reused IDs clears old search, viewer state and export draft", async () => {
      dispatchDesktopCommand("file.open", { path:`${folder}/Context B.ecproj` });
      await until(() => document.querySelector('.layer-name')?.textContent.includes("Other project")); await ready();
      assert(document.querySelector('[aria-label="Projekt durchsuchen"]').value === "", "Previous project's search hides the new project");
      assert(document.querySelector('.canvas-stage') !== stage && !document.querySelector('.canvas-grid'), "Previous project's viewer state survived replacement");
      click(button("Export")); await until(() => document.querySelector('.export-dialog'));
      assert(document.querySelector('[aria-label="Export Dateiname"]').value === "UX verification", "Previous project's export draft survived replacement");
      (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key:"Escape",bubbles:true }));
      await until(() => !document.querySelector('.export-dialog'));
    });
    await record("save and save-as preserve current search and viewer controls", async () => {
      const search = document.querySelector('[aria-label="Projekt durchsuchen"]');
      input(search,"verification"); click(button("Raster")); await nextUiCheck();
      const stage = document.querySelector('.canvas-stage');
      for (const [command,path] of [["file.save",`${folder}/Context B.ecproj`],["file.saveAs",`${folder}/Context saved as.ecproj`]]) {
        dispatchDesktopCommand(command,{path}); await nextUiCheck();
        await until(() => document.body.textContent.includes(path.split("/").pop())); await ready();
        assert(document.querySelector('[aria-label="Projekt durchsuchen"]') === search && search.value === "verification", "Save reset project search");
        assert(document.querySelector('.canvas-stage') === stage && document.querySelector('.canvas-grid'), "Save remounted viewer");
        const state = await engineCall("l8.snapshot"); assert(state.project.path === path && !state.project.dirty, "Save state mismatch");
      }
    });
    await record("failed project open retains local controls and saved project", async () => {
      const stage = document.querySelector('.canvas-stage');
      const before = await engineCall("l8.snapshot");
      dispatchDesktopCommand("file.open",{path:`${folder}/Missing context.ecproj`});
      await until(() => document.querySelector('.editor-error')); await until(() => document.querySelector('.editor[aria-busy="false"]'));
      assert(document.querySelector('.canvas-stage') === stage && document.querySelector('[aria-label="Projekt durchsuchen"]').value === "verification", "Failed open reset local controls");
      assert((await engineCall("l8.snapshot")).project.path === before.project.path, "Failed open replaced project");
      dispatchDesktopCommand("file.save"); await until(() => !document.querySelector('.editor-error')); await ready();
    });
    await record("reopening the same saved path refreshes project-local controls", async () => {
      const before = await engineCall("l8.snapshot"); const stage = document.querySelector('.canvas-stage');
      dispatchDesktopCommand("file.open",{path:before.project.path});
      await until(() => document.querySelector('.canvas-stage') !== stage); await ready();
      assert(document.querySelector('[aria-label="Projekt durchsuchen"]').value === "" && !document.querySelector('.canvas-grid'), "Same-path open retained stale controls");
    });
    await record("nested project folders, collapsed search, empty results and keyboard composition opening", async () => {
      const first = (await engineCall("l8.snapshot")).comp.id;
      await engineCall("project.newFolder",{name:"Outer"});
      const outer = (await engineCall("l8.snapshot")).project.items.find((item) => item.name === "Outer").id;
      await engineCall("project.newFolder",{name:"Inner",parent:outer});
      const inner = (await engineCall("l8.snapshot")).project.items.find((item) => item.name === "Inner").id;
      await engineCall("comp.new",{name:"Nested Ünicode",width:320,height:180,duration:1,frameRate:24});
      const nested = (await engineCall("l8.snapshot")).comp.id;
      await engineCall("project.move",{items:[nested],folder:inner}); await engineCall("comp.open",{comp:first});
      dispatchDesktopCommand("file.save"); await until(() => document.querySelector('.library-panel [data-studio-count] [aria-hidden]')?.textContent === "4"); await ready();
      const row = (name) => [...document.querySelectorAll('.project-item-list button')].find((control) => control.textContent.startsWith(name));
      assert(row("Outer") && !row("Inner") && !row("Nested"), "Collapsed folders reveal descendants");
      click(row("Outer")); await until(() => row("Inner")); assert(!row("Nested"), "Nested folder expanded unexpectedly");
      click(row("Inner")); await until(() => row("Nested"));
      click(row("Outer")); await until(() => !row("Inner"));
      const search = document.querySelector('[aria-label="Projekt durchsuchen"]');
      input(search,"  ÜNICODE  "); await until(() => row("Nested"));
      row("Nested").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));
      await until(() => document.querySelector('.composition-heading h2')?.textContent === "Nested Ünicode"); await ready();
      assert((await engineCall("l8.snapshot")).comp.id === nested, "Enter opened wrong composition");
      input(search,"absent phrase"); await until(() => document.querySelector('.project-list-empty')?.textContent.includes("Keine Treffer"));
      input(search,""); await until(() => row("Outer") && !row("Inner"));
      assert(!row("Nested"), "Search clearing lost collapsed folder state");
      click(row("UX verification")); row("UX verification").dispatchEvent(new MouseEvent("dblclick",{bubbles:true}));
      await until(() => document.querySelector('.composition-heading h2')?.textContent === "UX verification"); await ready();
    });
    await restorePreview();
    await invoke("benchmark_progress", { result:{ projectContextReady:true, checks:results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "export") {
    const folder = new URLSearchParams(location.search).get("folder");
    assert(isOwnedPath(folder), "Owned export folder required");
    assert(EXPORT_FORMATS.length === 14, "Export format inventory changed");
    const original = await engineCall("l8.snapshot");
    click(button("Export"));
    await until(() => document.querySelector('.export-dialog'));
    const target = document.querySelector('[aria-label="Export Zielordner"]');
    const name = document.querySelector('[aria-label="Export Dateiname"]');
    input(target, folder); input(name, "QA_Überprüfung"); await nextUiCheck();
    click(button("Alle 14 Formate anzeigen"));
    await until(() => document.querySelectorAll('.export-formats button').length === 14);
    const formatButton = (label) => [...document.querySelectorAll('.export-formats button')].find((item) => item.querySelector('strong')?.textContent === label);
    const oneFormat = async (id) => {
      await until(() => !document.querySelector('.export-format-fieldset').disabled);
      const format = EXPORT_FORMATS.find((item) => item.id === id);
      for (const item of [...document.querySelectorAll('.export-formats button[aria-pressed="true"]')]) if (item !== formatButton(format.label)) click(item);
      if (formatButton(format.label).getAttribute("aria-pressed") !== "true") click(formatButton(format.label));
      await nextUiCheck();
      assert(document.querySelectorAll('.export-formats button[aria-pressed="true"]').length === 1 && formatButton(format.label).getAttribute("aria-pressed") === "true", `Format selection failed: ${id}`);
    };
    const select = async (label, option) => {
      click(document.querySelector(`.export-dialog [aria-label="${label}"]`));
      await until(() => document.querySelector('[role="option"]'));
      click([...document.querySelectorAll('[role="option"]')].find((item) => item.textContent === option));
      await until(() => !document.querySelector('[role="listbox"]'));
      await nextUiCheck();
    };
    const runExport = async () => {
      const expected = [...document.querySelectorAll('.export-file-preview p')].map((item) => item.textContent);
      const count = (await engineCall("renderQueue.list")).items.length;
      await until(() => [...document.querySelectorAll('.export-dialog [data-slot="dialog-footer"] button[type="submit"]')].some((item) => !item.disabled));
      click([...document.querySelectorAll('.export-dialog [data-slot="dialog-footer"] button[type="submit"]')].find((item) => !item.disabled));
      const start = performance.now();
      let queue;
      while (true) {
        queue = await engineCall("renderQueue.list");
        if (queue.items.length > count && !queue.rendering) break;
        assert(performance.now()-start < 60000, "Export exceeded one minute");
        await nextUiCheck();
      }
      const item = queue.items.at(-1);
      assert(item.status === "Done", `Export failed: ${JSON.stringify(item.status)}`);
      const actual = [item.outputPath,...item.extraOutputs.map((output) => output.outputPath)];
      assert(JSON.stringify(actual) === JSON.stringify(expected), `Output path differs from preview: ${JSON.stringify({ expected,actual })}`);
      await until(() => !document.querySelector('.export-progress progress'));
      await until(() => !document.querySelector('[aria-label="Export Dateiname"]').matches(":disabled"));
      return item;
    };
    await record("export refuses no formats and invalid names before starting a job", async () => {
      const count = (await engineCall("renderQueue.list")).items.length;
      click(formatButton(EXPORT_FORMATS[0].label)); await nextUiCheck();
      assert(document.querySelector('.export-dialog [role="alert"]').textContent.includes("mindestens ein Format"), "Missing no-format warning");
      assert(document.querySelector('.export-dialog [data-slot="dialog-footer"] button[type="submit"]').disabled, "No-format export enabled");
      click(formatButton(EXPORT_FORMATS[0].label)); input(name,"bad/name"); await nextUiCheck();
      assert(document.querySelector('.export-dialog [data-slot="dialog-footer"] button[type="submit"]').disabled, "Invalid filename export enabled");
      assert((await engineCall("renderQueue.list")).items.length === count, "Validation created a job");
      input(name,"QA_Überprüfung"); await nextUiCheck();
    });
    for (const format of EXPORT_FORMATS) await record(`native export format ${format.id} with matching path preview`, async () => {
      await oneFormat(format.id); const item = await runExport();
      assert(item.outputPath.includes(`_${format.id}.`) || item.outputPath.includes(`_${format.id}/`), `Wrong format output for ${format.id}`);
      await invoke("benchmark_progress", { result: { exportedFormat:format.id,output:item.outputPath } });
    });
    await record("export selects another composition without changing the editor composition", async () => {
      await select("Export Komposition","Alternative"); await oneFormat("png"); input(name,"QA_Alternative"); await nextUiCheck();
      const item = await runExport(); assert(item.compName === "Alternative", "Wrong composition exported");
      assert((await engineCall("l8.snapshot")).comp.id === original.comp.id, "Export selection changed editor composition");
      await select("Export Komposition","UX verification"); input(name,"QA_Multi"); await nextUiCheck();
    });
    await record("export writes all 14 formats together and previews every actual output path", async () => {
      for (const item of [...document.querySelectorAll('.export-formats button[aria-pressed="false"]')]) click(item);
      await nextUiCheck(); const item = await runExport();
      assert(item.extraOutputs.length === 13, "Missing output variants");
    });
    await record("export accepts a literal backslash inside an owned POSIX folder", async () => {
      await oneFormat("h264"); input(target,folder+"/QA\\folder"); input(name,"QA_Path"); await nextUiCheck();
      await runExport(); input(target,folder); await nextUiCheck();
    });
    click(button("Erweiterte Optionen"));
    await until(() => document.querySelector('[aria-label="Export Bildrate"]')?.closest('[aria-hidden="false"]'));
    await record("export validates numeric and custom-range options without a job", async () => {
      const rate = document.querySelector('[aria-label="Export Bildrate"]'); input(rate,"0.5"); await nextUiCheck();
      assert(document.querySelector('.export-dialog [data-slot="dialog-footer"] button[type="submit"]').disabled, "Invalid FPS accepted"); input(rate,""); await nextUiCheck();
      await select("Zeitbereich","Eigener Bereich");
      input(document.querySelector('[aria-label="Export Start"]'),"0.2"); input(document.querySelector('[aria-label="Export Ende"]'),"0.1"); await nextUiCheck();
      assert(document.querySelector('.export-dialog [data-slot="dialog-footer"] button[type="submit"]').disabled, "Reversed custom range accepted");
      input(document.querySelector('[aria-label="Export Start"]'),"0.1"); input(document.querySelector('[aria-label="Export Ende"]'),"0.2"); await nextUiCheck();
    });
    await record("export applies half resolution, custom frame rate and time range", async () => {
      await select("Auflösung","½ · halbe Auflösung"); input(document.querySelector('[aria-label="Export Bildrate"]'),"20"); input(name,"QA_Options"); await nextUiCheck();
      await runExport();
    });
    await record("export applies mono 96 kHz audio options", async () => {
      await oneFormat("wav"); await select("Zeitbereich","Gesamte Komposition"); await select("Audio","Immer einschließen");
      await select("Abtastrate","96 kHz"); await select("Audiokanäle","Mono"); input(name,"QA_Audio"); await nextUiCheck();
      await runExport();
    });
    await record("export protects an imported source file against replacement", async () => {
      await oneFormat("h264"); input(name,"QA_Protected"); await nextUiCheck();
      const before = await engineCall("renderQueue.list");
      click([...document.querySelectorAll('.export-dialog [data-slot="dialog-footer"] button[type="submit"]')].find((item) => !item.disabled));
      await until(() => document.querySelector('.export-dialog .studio-error'));
      await until(() => !document.querySelector('[aria-label="Export Dateiname"]').matches(":disabled"));
      assert(!(await engineCall("renderQueue.list")).rendering, "Protected source export still running");
      await invoke("benchmark_progress", { result: { sourceProtection:document.querySelector('.export-dialog .studio-error').textContent,previousJobs:before.items.length } });
    });
    await restorePreview();
    await invoke("benchmark_progress", { result: { exportFormatsReady:true,checks:results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "tracking") {
    const initial = await engineCall("l8.snapshot");
    const title = initial.comp.layers.find((layer) => layer.name === "Title");
    const footage = initial.comp.layers.find((layer) => layer.type === "Footage");
    const choose = async () => {
      click(button("Werkzeuge"));
      await until(() => document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));
      click(document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));
      await until(() => document.querySelector('.canvas-viewport[data-tool="track"]'));
      const source = (await engineCall("l8.snapshot")).viewer.find((layer) => layer.id === footage.id);
      const point = source.quad.reduce((total, corner) => [total[0]+corner[0]/4,total[1]+corner[1]/4], [0,0]);
      const stage = document.querySelector('.canvas-stage').getBoundingClientRect();
      document.querySelector('.canvas-viewport').dispatchEvent(new PointerEvent("pointerdown", { bubbles:true, pointerId:1, button:0, clientX:stage.left+point[0]/initial.comp.width*stage.width, clientY:stage.top+point[1]/initial.comp.height*stage.height }));
      await until(() => document.querySelector('.canvas-tracking-panel'));
    };
    await record("video tracking point selection validates feature sizes and cancels without mutation", async () => {
      await choose();
      const size = document.querySelector('[aria-label="Größe des Tracking-Details"]');
      for (const value of ["", "7", "257"]) {
        input(size,value); await nextUiCheck();
        const apply = [...document.querySelectorAll('.canvas-tracking-panel button')].find((item) => item.textContent === "Bewegung übernehmen");
        assert(apply.disabled, "Invalid tracking size accepted");
      }
      input(size,"32"); await nextUiCheck(); click(button("Abbrechen"));
      await until(() => !document.querySelector('.canvas-tracking-panel'));
      assert(JSON.stringify((await engineCall("l8.snapshot")).layer.properties) === JSON.stringify(initial.layer.properties), "Cancelled point selection mutated target");
    });
    for (let pass=0; pass<3; pass++) {
    await record(`real video analysis ${pass+1} applies target motion and undoes in one step`, async () => {
      await choose(); click(button("Bewegung übernehmen"));
      await until(() => !document.querySelector('.canvas-tracking-panel'));
      await ready();
      const tracked = await engineCall("l8.snapshot");
      assert(tracked.project.time === initial.project.time, "Tracking moved the working playhead");
      assert(tracked.project.selectedLayers.length === 1 && tracked.project.selectedLayers[0] === title.id, "Tracking lost target selection");
      const find = (node,path) => node?.path === path ? node : node?.children?.map((child)=>find(child,path)).find(Boolean);
      assert(find(tracked.layer.properties,"transform/position").keys.length >= 2, "Video tracking did not create target keys");
      await until(() => document.querySelector('.canvas-viewport[data-tool="select"]'));
      const trackers = await engineCall("track.status", { layer:footage.id });
      await invoke("benchmark_progress", { result: { nativeVideoTracking: { keys:find(tracked.layer.properties,"transform/position").keys.length, trackers } } });
      click(button("Rückgängig")); await ready();
      assert(JSON.stringify((await engineCall("l8.snapshot")).layer.properties) === JSON.stringify(initial.layer.properties), "One undo did not restore target");
      click(button("Wiederholen")); await ready();
      assert(find((await engineCall("l8.snapshot")).layer.properties,"transform/position").keys.length >= 2, "Redo lost tracked keys");
      await until(() => document.querySelector('.canvas-viewport[data-tool="select"]'));
      await invoke("benchmark_progress", { result: { trackingToolAfterRedo:document.querySelector('.canvas-viewport')?.dataset.tool } });
    });
    if (pass<2) { click(button("Rückgängig")); await ready(); }
    }
    await restorePreview();
    await invoke("benchmark_progress", { result: { trackingReady:true,checks:results } });
    await new Promise(() => {});
  }
  if (["library", "effects"].includes(new URLSearchParams(location.search).get("scope"))) {
    await record("opening the effects tab loads the native effect catalog on demand", async () => {
      const untouched = key => {
        const state = queryClient.getQueryState(["engine", key]);
        return !state || (state.status === "pending" && state.fetchStatus === "idle");
      };
      assert(untouched("effects") && untouched("effectValues"), "Effect catalogs requested on the media tab");
      openEffectsTab();
      await until(() => document.querySelector(".effect-library-entry"));
      assert(untouched("builtinPresets"), "Animation presets requested on the effects tab");
    });
    const search = document.querySelector('.effect-library-search input');
    const baseline = await engineCall("l8.snapshot");
    const pixelAudit = new URLSearchParams(location.search).has("pixels");
    const baselineFrame = pixelAudit ? await engineCall("l8.frame", { time: 0, maxSide: 160 }) : null;
    await record("library favorites, empty search and category filtering do not mutate the project", async () => {
      input(search, "Gaussian Blur"); await nextUiCheck(); click(button("Gaussian Blur merken"));
      click(button("Favoriten")); await nextUiCheck(); assert(button("Gaussian Blur"), "Favorite missing");
      click(button("Gaussian Blur aus Favoriten entfernen"));
      await until(() => document.querySelector('.effect-library').textContent.includes("Noch keine passenden Favoriten."));
      click(button("Alle anzeigen")); await nextUiCheck();
      input(search, "not-a-real-effect-qa"); await nextUiCheck();
      assert(document.querySelector('.effect-library').textContent.includes("Keine passenden Effekte"), "No empty search state");
      click(button("Alle anzeigen")); await nextUiCheck();
      click(document.querySelector('.effect-library [aria-label="Kategorie"]'));
      await until(() => document.querySelector('[role="option"]'));
      const category = [...document.querySelectorAll('[role="option"]')].find((item) => item.textContent !== "Alle Kategorien");
      const categoryName = category.textContent; click(category);
      await until(() => !document.querySelector('[role="listbox"]'));
      assert([...document.querySelectorAll('.effect-library-entry small')].every((item) => item.textContent === categoryName), "Wrong category entry");
      assert(JSON.stringify((await engineCall("l8.snapshot")).comp) === JSON.stringify(baseline.comp), "Browsing changed project");
      click(button("Animationen")); await nextUiCheck();
    });
    const effectsMode = new URLSearchParams(location.search).get("scope") === "effects";
    if (effectsMode) { click([...document.querySelectorAll(".effect-library-kinds button")].find((item) => item.textContent === "Effekte")); await nextUiCheck(); }
    const presets = await engineCall(effectsMode ? "effect.list" : "anim.builtinPresets");
    const applyLabel = effectsMode ? "Effekt anwenden" : "Vorlage anwenden";
    for (const preset of presets) {
      await record(`${effectsMode ? "effect" : "builtin preset"} ${preset.id}: apply, rendered frame and atomic undo`, async () => {
        input(search, preset.id); await nextUiCheck();
        click(button(preset.name)); await nextUiCheck();
        click(button(applyLabel)); await ready();
        assert(!document.querySelector('.effect-library-error'), "Preset application failed: " + document.querySelector('.effect-library-error')?.textContent);
        const applied = await engineCall("l8.snapshot");
        assert(JSON.stringify(applied.layer.properties) !== JSON.stringify(baseline.layer.properties), "Preset made no property changes");
        const frame = await engineCall("l8.frame", { time: 2, maxSide: 160 });
        const image = new Image(); image.src = frame.src; await image.decode();
        assert(image.naturalWidth > 0 && image.naturalHeight > 0, "Preset frame did not decode");
        click(button("Rückgängig")); await ready();
        assert(JSON.stringify((await engineCall("l8.snapshot")).layer.properties) === JSON.stringify(baseline.layer.properties), "Preset undo did not restore properties");
        if (pixelAudit) {
          const restored = await engineCall("l8.frame", { time: 0, maxSide: 160 });
          if (restored.src !== baselineFrame.src) {
            await invoke("benchmark_progress", { result: { undoPixelsMismatch: { id: preset.id, before: baselineFrame.src, after: restored.src } } });
            throw new Error(`Undo changed rendered baseline pixels after ${preset.id}`);
          }
          const canvas = document.querySelector('canvas.composition-frame');
          if (canvas) {
            const rgba = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
            let ink = 0;
            for (let i=0;i<rgba.length;i+=4) if (rgba[i]>80 || rgba[i+1]>80 || rgba[i+2]>80) ink++;
            assert(ink > 10, `Viewer is black after Undo of ${preset.id}`);
          }
        }
      });
    }
    await record("library A/B/A layer navigation does not revive old application feedback", async () => {
      assert(document.querySelector('.effect-library [role="status"]'), "No original feedback to test");
      const layer = (name) => [...document.querySelectorAll('.layer-name')].find((item) => item.textContent.trim() === name);
      click(layer("Second")); await ready(); click(layer("Title")); await ready();
      assert(!document.querySelector('.effect-library [role="status"]'), "Old feedback reappeared after returning");
    });
    await record(`library blocks ${effectsMode ? "effect" : "preset"} application to a locked layer`, async () => {
      click(button("Sperren: Title")); await ready();
      const control = [...document.querySelectorAll('.effect-library button')].find((item) => item.textContent.includes(applyLabel));
      assert(control?.disabled, "Locked layer can be edited");
      control.click(); await nextUiCheck();
      assert(JSON.stringify((await engineCall("l8.snapshot")).layer.properties) === JSON.stringify(baseline.layer.properties), "Locked preset mutated layer");
      click(button("Sperren: Title")); await ready();
    });
    await restorePreview();
    await invoke("benchmark_progress", { result: { libraryReady: true, kind: effectsMode ? "effects" : "presets", entries: presets.length, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "files") {
    const path = new URLSearchParams(location.search).get("project");
    const directory = path.slice(0, path.lastIndexOf("/"));
    const before = await engineCall("l8.snapshot");
    for (const [command, name] of [["file.open","Corrupt.ecproj"],["file.open","Binary.ecproj"],["file.open","Unreadable.ecproj"],["file.open","Missing.ecproj"],["file.saveAs","No directory/Project.ecproj"],["file.import","Unsupported.xyz"],["file.import","Corrupt.png"],["file.import","Missing.png"]]) {
      await record(`${command} reports ${name} without changing the project`, async () => {
        const target = `${directory}/${name}`;
        dispatchDesktopCommand(command, command === "file.import" ? { paths: [target] } : { path: target });
        await nextUiCheck();
        await until(() => document.querySelector('.editor-error button'));
        const details = document.querySelector('.editor-error button');
        if (details.getAttribute("aria-expanded") !== "true") click(details);
        await until(() => document.querySelector('.editor-error pre')?.textContent.includes(name === "Binary.ecproj" ? "not a text project file" : name.split("/").pop()));
        await until(() => document.querySelector('.editor[aria-busy="false"]'));
        const after = await engineCall("l8.snapshot");
        assert(after.project.path === before.project.path && after.project.dirty === before.project.dirty && JSON.stringify(after.comp) === JSON.stringify(before.comp) && JSON.stringify(after.project.items) === JSON.stringify(before.project.items), "Failed file action mutated project");
      });
    }
    await record("partial media import reports failure, keeps the valid layer and undoes atomically", async () => {
      const paths = [new URLSearchParams(location.search).get("fixture"), `${directory}/Missing.png`];
      assert(paths[0], "Valid media fixture required");
      dispatchDesktopCommand("file.import", { paths });
      await nextUiCheck();
      await until(() => document.querySelector('.editor-error')?.textContent.includes("Nicht alle Dateien"));
      await until(() => document.querySelector('.editor[aria-busy="false"]'));
      const imported = await engineCall("l8.snapshot");
      assert(imported.comp.layers.length === before.comp.layers.length + 1 && imported.project.items.length === before.project.items.length + 1, "Partial import lost the valid item");
      await until(() => [...document.querySelectorAll('button[aria-label="Rückgängig"]')].some((item) => !item.disabled));
      click(button("Rückgängig"));
      await until(() => !document.querySelector('.editor-error'));
      await ready();
      const undone = await engineCall("l8.snapshot");
      assert(JSON.stringify(undone.comp) === JSON.stringify(before.comp) && undone.project.items.length === before.project.items.length, "Partial import undo was not atomic");
      dispatchDesktopCommand("file.import", { paths });
      await nextUiCheck();
      await until(() => document.querySelector('.editor-error')?.textContent.includes("Nicht alle Dateien"));
      await until(() => document.querySelector('.editor[aria-busy="false"]'));
    });
    const details = document.querySelector('.editor-error button');
    if (details?.getAttribute("aria-expanded") === "true") click(details);
    for (let index=0; index<6; index++) await nextUiCheck();
    assert(!document.querySelector('.editor-error pre') || document.querySelector('.editor-error pre').closest('[aria-hidden="true"]'), "Technical details are not collapsed");
    await restorePreview();
    await invoke("benchmark_progress", { result: { fileErrorsReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "overview") {
    const path = new URLSearchParams(location.search).get("project");
    const editor = document.querySelector('.editor');
    const open = async () => { const opener = button("Projekte"); opener.focus(); click(opener); await until(() => document.querySelector('.studio-overview [aria-label="Projekte suchen"]')?.value === ""); };
    const escape = async () => { (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await until(() => !document.querySelector('.studio-overview')); };
    await record("overview repeated open, Escape and search focus preserve the editor", async () => {
      for (let index=0; index<3; index++) {
        await open();
        await until(() => document.activeElement?.getAttribute("aria-label") === "Projekte suchen");
        input(document.activeElement, "xyz"); await Promise.resolve();
        assert(document.querySelector('.studio-overview').textContent.includes("Keine Treffer"), "Missing empty search state");
        await escape();
        assert(document.querySelector('.editor') === editor, "Overview remounted editor");
        await until(() => document.activeElement === button("Projekte"));
      }
    });
    await record("overview composition search, metadata and opening current composition", async () => {
      await open(); click(button("Kompositionen verwalten1"));
      await until(() => document.querySelector('[aria-label="Kompositionen im Projekt suchen"]'));
      const search = document.querySelector('[aria-label="Kompositionen im Projekt suchen"]');
      input(search, "verification"); await Promise.resolve();
      assert(document.querySelectorAll('.studio-composition-grid li').length === 1, "Composition filter mismatch");
      input(search, "absent"); await Promise.resolve();
      assert(document.querySelector('.studio-overview').textContent.includes("Keine Treffer"), "Missing composition empty state");
      input(search, ""); await Promise.resolve(); click(button("UX verification öffnen"));
      await until(() => !document.querySelector('.studio-overview')); await ready();
    });
    await record("missing recent file reports an error and keeps the current project", async () => {
      const before = await engineCall("l8.snapshot"); await open();
      const recent = [...document.querySelectorAll('.studio-recent-project')].find((item) => item.textContent.includes(".missing"));
      click(recent);
      await until(() => document.querySelector('.studio-overview [role="alert"]'));
      const after = await engineCall("l8.snapshot");
      assert(after.project.path === before.project.path && JSON.stringify(after.comp) === JSON.stringify(before.comp), "Missing file replaced current project");
      assert(!document.querySelector('.studio-overview button[disabled]'), "Failed open left controls locked");
      click(recent.closest("li").querySelector('button[aria-label$="aus Verlauf entfernen"]'));
      await until(() => !recent.isConnected);
      const history = JSON.parse(localStorage.getItem(RECENT_PROJECTS_KEY));
      assert(history.some(entry => entry.path === path) && !history.some(entry => entry.path === path + ".missing"), "Removing a missing entry changed unrelated history");
      assert(document.activeElement?.getAttribute("aria-label") === "Projekte suchen", "Removing a recent entry lost keyboard focus");
      await escape();
    });
    await record("overview hands off composition creation and cancellation without mutation", async () => {
      await open(); click(button("Kompositionen verwalten1"));
      await until(() => document.querySelector('[aria-label="Kompositionen im Projekt suchen"]'));
      const before = await engineCall("l8.snapshot"); click(button("Neue Komposition"));
      await until(() => document.querySelector('.composition-create-dialog') && !document.querySelector('.studio-overview'));
      click(button("Abbrechen")); await until(() => !document.querySelector('.composition-create-dialog'));
      assert(JSON.stringify((await engineCall("l8.snapshot")).comp) === JSON.stringify(before.comp), "Creation cancellation mutated project");
    });
    await record("overview new project creates one default composition", async () => {
      await open(); click(button("Neues Projekt"));
      await until(() => !document.querySelector('.studio-overview')); await ready();
      const current = await engineCall("l8.snapshot");
      assert(current.project.path === null && current.project.items.filter((item) => item.type === "Composition").length === 1, "New project structure mismatch");
      assert(current.comp.name === "Hauptkomposition" && current.comp.width === 1920 && current.comp.height === 1080, "New project default missing");
    });
    await open();
    localStorage.removeItem(RECENT_PROJECTS_KEY);
    window.dispatchEvent(new StorageEvent("storage", { key: RECENT_PROJECTS_KEY }));
    await until(() => document.querySelector('.studio-overview').textContent.includes("Noch keine Projekte"));
    assert([...document.querySelectorAll('.studio-overview button')].filter((item) => /^(Projekt öffnen|Öffnen) …$/.test(item.textContent.trim())).length === 1, "Duplicate project-open action");
    await restorePreview();
    await invoke("benchmark_progress", { result: { overviewReady: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "composition") {
    const form = document.querySelector('.composition-settings-form');
    const field = (name) => form.querySelector(`input[aria-label="${name}"]`);
    const submit = () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    const original = (await engineCall("l8.snapshot")).comp;
    for (const [label, value, reset] of [
      ["Kompositionsname", " ", original.name], ["Kompositionsbreite", "", "640"],
      ["Kompositionsbreite", "3", "640"], ["Kompositionsbreite", "30001", "640"],
      ["Kompositionsbreite", "4.5", "640"], ["Kompositionshöhe", "0", "360"],
      ["Kompositionsbildrate", "", "30"], ["Kompositionsbildrate", "0", "30"],
      ["Kompositionsbildrate", "1001", "30"], ["Kompositionsdauer", "0", "5"],
      ["Kompositionsdauer", "-1", "5"], ["Kompositionsdauer", "0.001", "5"],
    ]) {
      await record(`composition rejects ${label}: ${JSON.stringify(value)}`, async () => {
        input(field(label), value); await Promise.resolve(); submit();
        await until(() => form.querySelector('[role="alert"]'));
        const current = (await engineCall("l8.snapshot")).comp;
        assert(JSON.stringify(current) === JSON.stringify(original), "Invalid setting mutated composition");
        input(field(label), reset); await Promise.resolve();
      });
    }
    for (const [label, width, height] of [["16:9 · HD",1280,720],["16:9 · Full HD",1920,1080],["16:9 · 4K",3840,2160],["9:16 · Hochformat",1080,1920],["1:1 · Quadrat",1080,1080],["4:5 · Portrait",1080,1350]]) {
      await record(`composition format ${label} and atomic undo`, async () => {
        click(form.querySelector('[aria-label="Bildformat"]'));
        await until(() => document.querySelector('[role="option"]'));
        const option = [...document.querySelectorAll('[role="option"]')].find((item) => item.textContent.trim() === label);
        click(option); await until(() => !document.querySelector('[role="listbox"]'));
        await Promise.resolve(); submit(); await ready();
        const current = (await engineCall("l8.snapshot")).comp;
        assert(current.width === width && current.height === height, "Wrong format size");
        click(button("Rückgängig")); await ready();
        const restored = (await engineCall("l8.snapshot")).comp;
        assert(restored.width === original.width && restored.height === original.height, "Format undo incomplete");
      });
    }
    for (const rate of [24000/1001,30000/1001,60]) {
      await record(`composition exact frame rate ${rate} survives a name-only edit`, async () => {
        input(field("Kompositionsbildrate"), String(rate)); await Promise.resolve(); submit(); await ready();
        assert(Math.abs((await engineCall("l8.snapshot")).comp.frameRate-rate)<1e-10, "Fractional rate changed");
        input(field("Kompositionsname"), "Rate · 空"); await Promise.resolve(); submit(); await ready();
        assert(Math.abs((await engineCall("l8.snapshot")).comp.frameRate-rate)<1e-10, "Name-only edit rounded rate");
        click(button("Rückgängig")); await ready(); click(button("Rückgängig")); await ready();
      });
    }
    await restorePreview();
    if (new URLSearchParams(location.search).has("hold")) {
      await invoke("benchmark_progress", { result: { compositionSettingsReady: true, checks: results } });
      await new Promise(() => {});
    }
    await invoke("benchmark_result", { result: { suite: "composition-settings", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "addons") {
    const initial = await engineCall("l8.snapshot");
    const choose = async (label, option) => {
      const control = document.querySelector(`button[aria-label="${label}"]`);
      assert(control && !control.disabled, `Missing addon option: ${label}`);
      click(control);
      const find = () => [...document.querySelectorAll('[role="option"]')].find((item) => item.textContent.trim() === option);
      await until(find);
      click(find());
      await until(() => !document.querySelector('[role="listbox"]'));
    };
    await record("addon validates empty and oversized text without editing the project", async () => {
      click(button("Addons"));
      await until(() => document.querySelector('.match-cut-tool form input'));
      const text = document.querySelector('.match-cut-tool form input');
      input(text, "");
      await until(() => document.querySelector('.match-cut-result [role="alert"]'));
      assert([...document.querySelectorAll("button")].find((item) => item.textContent.trim() === "Match Cut erstellen")?.disabled, "Empty addon text can generate");
      for (const character of ["🌿", "e\u0301", "👨‍👩‍👧‍👦"]) {
        input(text, character.repeat(49));
        await until(() => text.value === character.repeat(48));
        assert(!document.querySelector('.match-cut-tool form button[type="submit"]').disabled, "48 visible characters are rejected");
      }
      const snapshot = await engineCall("l8.snapshot");
      assert(snapshot.comp.id === initial.comp.id && snapshot.comp.layers.length === initial.comp.layers.length, "Addon validation edited the project");
      (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await until(() => !document.querySelector('.addons-dialog'));
    });
    await record("addon preview plays, pauses and closes without editing the project", async () => {
      click(button("Addons"));
      await until(() => document.querySelector('.match-cut-tool form input'));
      input(document.querySelector('.match-cut-tool form input'), "Grüße & L8");
      await nextUiCheck();
      const play = button("Vorschau abspielen");
      if (play.disabled) assert(matchMedia("(prefers-reduced-motion: reduce)").matches, "Preview is disabled without reduced motion");
      else {
        const before = document.querySelector('.match-cut-preview svg').textContent;
        click(play);
        await until(() => document.querySelector('.match-cut-preview svg').textContent !== before);
        click(button("Vorschau pausieren"));
        await until(() => document.querySelector('button[aria-label="Vorschau abspielen"]'));
      }
      assert((await engineCall("l8.snapshot")).comp.id === initial.comp.id, "Preview edited the project");
      (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await until(() => !document.querySelector('.addons-dialog'));
      await until(() => document.activeElement === button("Addons"));
    });
    if (new URLSearchParams(location.search).get("pause") === "options") {
      click(button("Addons"));
      await until(() => document.querySelector('.match-cut-tool form input'));
      input(document.querySelector('.match-cut-tool form input'), "Grüße & L8");
      click([...document.querySelectorAll('.match-cut-tool form button')].find((item) => item.textContent.endsWith("Weitere Optionen")));
      await until(() => document.querySelector('button[aria-label="Match-Cut-Stil"]'));
      await restorePreview();
      await invoke("benchmark_progress", { result: { addonOptionsScreenshot: true } });
      await new Promise(() => {});
    }
    for (const [format, width, height] of [["9:16", 1080, 1920], ["1:1", 1080, 1080], ["16:9", 1920, 1080]]) for (const style of ["Zeitung", "Schreibmaschine", "Magazin"]) for (const duration of [1, 5]) for (const rate of [3, 12]) {
      await record(`addon ${format}/${style}/${duration}s/${rate}cuts generates and undoes`, async () => {
        click(button("Addons"));
        await until(() => document.querySelector('.match-cut-tool form input'));
        input(document.querySelector('.match-cut-tool form input'), "Grüße & L8");
        click(button(format));
        click([...document.querySelectorAll('.match-cut-tool form button')].find((item) => item.textContent.endsWith("Weitere Optionen")));
        await until(() => document.querySelector('button[aria-label="Match-Cut-Stil"]'));
        await choose("Match-Cut-Stil", style);
        await choose("Match-Cut-Dauer", `${duration} s`);
        await choose("Schnitte pro Sekunde", `${rate} Schnitte/s`);
        const highlight = style === "Zeitung" ? "Gelb" : style === "Schreibmaschine" ? "Apricot" : "Salbei";
        await choose("Markierungsfarbe", highlight);
        await until(() => !document.querySelector('.match-cut-tool form button[type="submit"]').disabled);
        click(button("Match Cut erstellen"));
        await until(() => document.querySelector('.match-cut-result [role="status"]'));
        await ready();
        const snapshot = await engineCall("l8.snapshot");
        const comp = snapshot.comp;
        assert(comp.id !== initial.comp.id && comp.width === width && comp.height === height && comp.duration === duration && comp.frameRate === 30, "Wrong generated composition settings");
        assert(comp.layers.length === 1 + 2 * duration * rate, "Wrong generated scene count");
        const texts = comp.layers.filter((layer) => layer.type === "Text");
        assert(texts.length === duration * rate && Math.min(...texts.map((layer) => layer.in)) === 0 && Math.max(...texts.map((layer) => layer.out)) === duration, "Text scenes do not cover the requested duration");
        assert(texts.every((layer) => layer.out > layer.in && Math.abs(layer.in * 30 - Math.round(layer.in * 30)) < 1e-5 && Math.abs(layer.out * 30 - Math.round(layer.out * 30)) < 1e-5), "Scene timing is not on the frame grid");
        const ordered = texts.toSorted((a, b) => a.in - b.in);
        assert(ordered.every((layer, index) => !index || Math.abs(ordered[index - 1].out - layer.in) < 1e-6), "Generated scenes have a gap or overlap");
        if (new URLSearchParams(location.search).get("pause") === "generated") {
          const frame = await engineCall("l8.frame", { time: 0, maxSide: 640 });
          await invoke("benchmark_progress", { result: { addonFrame: frame, fonts: await engineCall("text.fonts", { query: "Times" }) } });
          click(button("Im Editor öffnen"));
          await until(() => !document.querySelector('.addons-dialog'));
          await restorePreview();
          await invoke("benchmark_progress", { result: { addonGeneratedScreenshot: true } });
          await new Promise(() => {});
        }
        for (const time of [0, duration - 1 / 30]) {
          const frame = await engineCall("l8.frame", { time, maxSide: 320 });
          const image = new Image(); image.src = frame.src; await image.decode();
          const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d"); context.drawImage(image, 0, 0);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let ink = 0;
          for (let index = 0; index < pixels.length; index += 4) if (pixels[index + 3] && Math.max(pixels[index], pixels[index + 1], pixels[index + 2]) < 90) ink += 1;
          assert(ink > 0, `Generated frame has no visible text ink at ${time}`);
        }
        click(button("Im Editor öffnen"));
        await until(() => !document.querySelector('.addons-dialog'));
        click(button("Rückgängig"));
        await ready();
        const restored = await engineCall("l8.snapshot");
        assert(restored.comp?.id === initial.comp.id && restored.comp.layers.length === initial.comp.layers.length && restored.comp.layers[0].id === initial.comp.layers[0].id, "Addon generation did not undo atomically to the previous composition");
        click(button("Wiederholen")); await ready();
        const redone = await engineCall("l8.snapshot");
        assert(JSON.stringify(redone.comp) === JSON.stringify(snapshot.comp), "Addon Redo did not restore the entire generated composition");
        if (new URLSearchParams(location.search).get("pause") === "redone") {
          await restorePreview();
          await invoke("benchmark_progress", { result: { addonRedoneReady: true, comp: redone.comp.id } });
          await new Promise(() => {});
        }
        click(button("Rückgängig")); await ready();
      });
    }
    await restorePreview();
    await invoke("benchmark_result", { result: { suite: "addons", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (router) {
    await record("settings routes preserve editor instances, timeline state and hidden shortcut isolation", async () => {
      const editor = document.querySelector(".editor");
      const search = document.querySelector('input[aria-label="Ebenen suchen"]');
      input(search, "Title");
      click(button("Timeline vergrößern"));
      await until(() => document.querySelector('[aria-label="Timeline-Zoom"]').value === "2");
      for (const path of ["/settings/desktop", "/settings/health", "/settings/desktop"]) {
        await router.navigate({ to: path });
        await until(() => document.querySelector('.editor-host[inert]') && document.querySelector('.settings-page'));
        assert(editor.isConnected, "Navigating to settings unmounted the editor");
        document.activeElement?.blur();
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "c", code: "KeyC", bubbles: true }));
        document.dispatchEvent(new KeyboardEvent("keyup", { key: "c", code: "KeyC", bubbles: true }));
        await nextUiCheck();
        assert(editor.querySelector(".layer-timeline")?.dataset.cutMode === "false", "Hidden editor reacted to a shortcut");
        const back = [...document.querySelectorAll('a')].find((link) => link.textContent.includes("Zum Editor"));
        assert(back, "Return link missing");
        click(back);
        await until(() => document.querySelector('.editor-host:not([inert])'));
        assert(document.querySelector(".editor") === editor && document.querySelector('input[aria-label="Ebenen suchen"]') === search, "Returning replaced editor controls");
        assert(search.value === "Title" && document.querySelector('[aria-label="Timeline-Zoom"]').value === "2", "Settings navigation lost timeline state");
      }
    });
    await record("leaving the editor stops playback and hidden Space does not restart it", async () => {
      click(button("Vorschau wiedergeben"));
      await until(() => document.querySelector('button[aria-label="Vorschau anhalten"]'));
      await router.navigate({ to: "/settings/desktop" });
      await until(() => document.querySelector('.editor-host[inert]') && document.querySelector('button[aria-label="Vorschau wiedergeben"]'));
      document.activeElement?.blur();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }));
      document.dispatchEvent(new KeyboardEvent("keyup", { key: " ", code: "Space", bubbles: true }));
      await nextUiCheck();
      assert(!document.querySelector('button[aria-label="Vorschau anhalten"]'), "Hidden Space restarted playback");
      click([...document.querySelectorAll('a')].find((link) => link.textContent.includes("Zum Editor")));
      await until(() => document.querySelector('.editor-host:not([inert])'));
      await ready();
    });
    await record("native undo returns from settings to the preserved editor and redo restores its layer", async () => {
      const initial = await engineCall("l8.snapshot");
      await router.navigate({ to: "/settings/desktop" });
      await until(() => document.querySelector('.editor-host[inert]'));
      assert(dispatchDesktopCommand("edit.undo"), "Native undo was not routed");
      await until(() => document.querySelector('.editor-host:not([inert])'));
      await until(() => document.querySelectorAll('.layer-timeline-row').length === initial.comp.layers.length - 1);
      await ready();
      assert((await engineCall("l8.snapshot")).comp.layers.length === initial.comp.layers.length - 1, "Native undo did not execute");
      assert(dispatchDesktopCommand("edit.redo"), "Native redo was not routed");
      await until(() => document.querySelectorAll('.layer-timeline-row').length === initial.comp.layers.length);
      await ready();
      assert((await engineCall("l8.snapshot")).comp.layers.length === initial.comp.layers.length, "Native redo did not restore the layer");
    });
    await restorePreview();
    if (new URLSearchParams(location.search).has("hold")) {
      await invoke("benchmark_progress", { result: { routesScreenshot: true } });
      await new Promise(() => {});
    }
    await invoke("benchmark_result", { result: { suite: "routes", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "timeline") {
    await record("timeline tabs load on demand and retain unapplied clip and output drafts", async () => {
      const workspace = document.querySelector(".timeline-workspace");
      assert(!workspace.querySelector(".track-timeline, .render-queue-panel"), "Unvisited timeline panels mounted");
      const layer = workspace.querySelector(".layer-name");
      const before = (await engineCall("l8.snapshot")).comp.layers[0];
      click(layer); await ready();
      click(button("Spuren"));
      const field = label => workspace.querySelector(`input[aria-label="${label}"]`);
      await until(() => field("Clip-Anfang"));
      input(field("Clip-Anfang"), "1");
      click(button("Timeline vergrößern"));
      click(button("Renderliste"));
      await until(() => field("Render-Ausgabepfad"));
      input(field("Render-Ausgabepfad"), "/tmp/Entwurf.mp4");
      click(button("Spuren"));
      await until(() => field("Clip-Anfang")?.value === "1" && !field("Clip-Anfang").closest("[hidden]"));
      assert(workspace.querySelector(".track-timeline [aria-label='Timeline-Zoom']").value === "2", "Track zoom was lost");
      const after = await engineCall("l8.snapshot");
      assert(after.comp.layers[0].in === before.in && after.project.selectedLayers.includes(before.id), "Switching tabs changed the native clip or selection");
      input(field("Clip-Anfang"), String(before.in));
      click(button("Renderliste"));
      await until(() => field("Render-Ausgabepfad")?.value === "/tmp/Entwurf.mp4");
      input(field("Render-Ausgabepfad"), "");
      click(button("Ebenen"));
      await until(() => !layer.closest("[hidden]"));
    });
    await record("browsing layer search results preserves the native selection, tool and playhead", async () => {
      const before = await engineCall("l8.snapshot");
      const field = document.querySelector('input[aria-label="Ebenen suchen"]');
      const press = key => {
        for (const type of ["keydown", "keyup"]) {
          document.activeElement.dispatchEvent(new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true }));
        }
      };
      await selectCanvasTool("Schneiden");
      await ready();
      input(field, "Tit");
      await until(() => document.querySelector("button.layer-name:enabled")?.textContent === "Title");
      field.focus();
      assert(document.activeElement === field, "Layer search did not receive focus");
      press("ArrowDown");
      assert(document.activeElement.matches("button.layer-name") && document.activeElement.textContent === "Title", `Layer search left focus on ${document.activeElement.tagName} ${document.activeElement.className}`);
      press("End"); press("Home"); press("Escape");
      await ready();
      assert(document.activeElement === field && field.value === "Tit", "Escape lost the filter or its focus");
      assert(timelineCutActive(), "Returning to layer search cancelled the active tool");
      const after = await engineCall("l8.snapshot");
      assert(before.project.time === after.project.time && JSON.stringify(before.project.selectedLayers) === JSON.stringify(after.project.selectedLayers), "Browsing layers changed the native time or selection");
      input(field, "");
      await selectCanvasTool("Auswählen");
    });
    await record("applying a fractional trim through the form snaps only the edited edge and supports undo", async () => {
      const initial = (await engineCall("l8.snapshot")).comp.layers[0];
      click(button("Spuren"));
      const form = document.querySelector(".timeline-clip-settings");
      const end = form.querySelector('input[aria-label="Clip-Ende"]');
      input(end, "4.26");
      await until(() => !form.querySelector('button[type="submit"]').disabled);
      click(form.querySelector('button[type="submit"]'));
      await ready();
      const { comp } = await engineCall("l8.snapshot");
      const expected = Math.round(4.26 * comp.frameRate) / comp.frameRate;
      assert(Math.abs(comp.layers[0].out - expected) < 1e-6 && comp.layers[0].in === initial.in, "Fractional trim failed or changed the opposite edge");
      click(button("Rückgängig")); await ready();
      const restored = (await engineCall("l8.snapshot")).comp.layers[0];
      assert(restored.id === initial.id && restored.out === initial.out && restored.in === initial.in, "Undo failed to restore clip timing");
      click(button("Ebenen"));
    });
    await record("repeated timeline cuts preserve time and track membership and undo separately", async () => {
      const initial = await engineCall("l8.snapshot");
      const title = initial.comp.layers[0];
      await selectCanvasTool("Schneiden");
      await until(() => document.querySelector(`button[aria-label="${title.name} schneiden"]`));
      const cutAt = async (layer, time) => {
        const index = (await engineCall("l8.snapshot")).comp.layers.findIndex((item) => item.id === layer.id);
        const bar = document.querySelectorAll(".layer-timeline-row")[index]?.querySelector(`button[aria-label="${layer.name} schneiden"]`);
        assert(bar, "Cut target missing");
        const rect = bar.closest(".layer-time-cell").getBoundingClientRect();
        bar.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX: rect.left + time / initial.comp.duration * rect.width }));
        await ready();
      };
      await cutAt(title, 0);
      await cutAt(title, 5);
      assert((await engineCall("l8.snapshot")).comp.layers.length === 1, "Boundary click split the layer");
      await cutAt(title, 2);
      let snapshot = await engineCall("l8.snapshot");
      assert(snapshot.comp.layers.length === 2, "First cut did not split the layer");
      const right = snapshot.comp.layers.find((layer) => layer.id !== title.id);
      assert(snapshot.comp.layers.find((layer) => layer.id === title.id).out === 2 && right.in === 2 && right.out === 5, "Wrong first cut boundaries");
      assert(snapshot.project.time === initial.project.time, "Cut moved the playhead");
      assert(timelineCutActive(), "Cut mode ended after one cut");
      await cutAt(right, 3);
      snapshot = await engineCall("l8.snapshot");
      assert(snapshot.comp.layers.length === 3 && snapshot.project.time === initial.project.time, "Second cut failed or changed time");
      const members = snapshot.comp.timelineTracks.flatMap((track) => track.layers);
      assert(new Set(members).size === 3 && snapshot.comp.layers.every((layer) => members.includes(layer.id)), "Cut lost track membership");
      click(button("Rückgängig"));
      await ready();
      assert((await engineCall("l8.snapshot")).comp.layers.length === 2, "Second cut was not one undo step");
      click(button("Rückgängig"));
      await ready();
      const restored = (await engineCall("l8.snapshot")).comp.layers;
      assert(restored.length === 1 && restored[0].id === title.id && restored[0].in === title.in && restored[0].out === title.out, "First cut did not fully undo");
      const cutLayers = snapshot.comp.layers;
      for (const expected of [2, 3]) {
        click(button("Wiederholen")); await ready();
        assert((await engineCall("l8.snapshot")).comp.layers.length === expected, "Cut Redo did not restore its single step");
      }
      const redone = await engineCall("l8.snapshot");
      assert(JSON.stringify(redone.comp.layers) === JSON.stringify(cutLayers) && redone.project.time === initial.project.time, "Cut Redo changed its boundaries or time");
      click(button("Rückgängig")); await ready(); click(button("Rückgängig")); await ready();
      await selectCanvasTool("Auswählen");
    });
    await record("keyboard trim moves each edge by one frame and undo restores it", async () => {
      const initial = (await engineCall("l8.snapshot")).comp.layers[0];
      for (const [edge, label, key, expected] of [["in", "Anfang", "ArrowRight", 1 / 30], ["out", "Ende", "ArrowLeft", 5 - 1 / 30]]) {
        const handle = document.querySelector(`[role="slider"][aria-label="${initial.name} ${label}"]`);
        assert(handle, "Trim handle missing");
        handle.focus();
        handle.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
        handle.dispatchEvent(new KeyboardEvent("keyup", { key, bubbles: true }));
        await ready();
        const value = (await engineCall("l8.snapshot")).comp.layers.find((layer) => layer.id === initial.id)[edge];
        assert(Math.abs(value - expected) < 1e-6, `Wrong keyboard trim ${edge}: ${value}`);
        click(button("Rückgängig"));
        await ready();
        assert((await engineCall("l8.snapshot")).comp.layers.find((layer) => layer.id === initial.id)[edge] === initial[edge], "Trim did not undo");
      }
    });
    await restorePreview();
    await invoke("benchmark_result", { result: { suite: "timeline", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "inspector") {
    await record("source text edits preserve formatting and recover from invalid size", async () => {
      const snapshot = await engineCall("l8.snapshot");
      const findText = (node) => node?.type === "text" ? node : node?.children?.map(findText).find(Boolean);
      const source = findText(snapshot.layer.properties);
      assert(source, "Source Text property missing");
      const sourceLabel = propertyLabel(source.path, source.name);
      const trigger = [...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find((item) => item.textContent.endsWith("Text"));
      click(trigger);
      await until(() => document.querySelector(`textarea[aria-label="${sourceLabel}"]`));
      const text = document.querySelector(`textarea[aria-label="${sourceLabel}"]`);
      assert(text.value === "Title", "Inspector still exposes JSON instead of text");
      const details = document.querySelector(`textarea[aria-label="${sourceLabel} Dokumentdetails"]`);
      assert(!details || details.closest('[inert]'), "Expert JSON is visible by default");
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(text, 'Grüße 🌿\n"L8"');
      text.dispatchEvent(new Event("input", { bubbles: true }));
      await nextUiCheck();
      text.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await ready();
      const changed = findText((await engineCall("l8.snapshot")).layer.properties);
      assert(changed.document.text === 'Grüße 🌿\n"L8"', "Unicode text was not saved");
      assert(changed.document.size === source.document.size && JSON.stringify(changed.document.fill) === JSON.stringify(source.document.fill), "Text edit changed existing formatting");
      assert(document.querySelector(`textarea[aria-label="${sourceLabel}"]`) === text, "Text field remounted after save");
      click([...document.querySelectorAll('.text-document-input button')].find((item) => item.textContent.endsWith("Textformat")));
      await until(() => document.querySelector(`input[aria-label="${sourceLabel} Schriftgröße"]`));
      const size = document.querySelector(`input[aria-label="${sourceLabel} Schriftgröße"]`);
      input(size, "");
      await nextUiCheck();
      size.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await until(() => document.querySelector('.property-field-text [role="alert"]'));
      assert(findText((await engineCall("l8.snapshot")).layer.properties).document.size === source.document.size, "Invalid size mutated the engine");
      input(size, "96");
      await nextUiCheck();
      size.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await ready();
      assert(findText((await engineCall("l8.snapshot")).layer.properties).document.size === 96, "Valid size did not recover");
      click(button("Rückgängig"));
      await ready();
      assert(size.value === String(source.document.size), "Size did not synchronize after undo");
    });
    await record("broken thumbnail data displays a fallback and a new source recovers", async () => {
      const item = { id: -1, name: "QA thumbnail", type: "Footage" };
      const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
      const key = ["project-thumbnail", 0, item.id];
      client.setQueryData(key, "data:image/png;base64,broken");
      const fixture = document.createElement("div");
      fixture.id = "qa-thumbnail";
      fixture.style.cssText = "position:fixed;bottom:40px;left:80px;z-index:1000;background:var(--l8-plate);padding:12px;border:1px solid var(--l8-line)";
      document.body.append(fixture);
      const { QueryClientProvider } = await import("@tanstack/react-query");
      const root = createRoot(fixture);
      root.render(createElement(QueryClientProvider, { client }, createElement(ProjectThumbnail, { item })));
      await until(() => fixture.textContent.includes("Keine Vorschau"));
      assert(!fixture.querySelector("img"), "Broken image was not removed");
      const frame = await engineCall("l8.frame", { time: 0, maxSide: 64 });
      client.setQueryData(key, frame.src);
      await until(() => fixture.querySelector("img")?.complete && fixture.querySelector("img")?.naturalWidth > 0);
      assert(!fixture.textContent.includes("Keine Vorschau"), "Thumbnail did not recover for valid data");
      root.unmount();
      fixture.remove();
    });
    await restorePreview();
    if (new URLSearchParams(location.search).has("hold")) {
      await invoke("benchmark_progress", { result: { inspectorScreenshot: true } });
      await new Promise(() => {});
    }
    await invoke("benchmark_result", { result: { suite: "inspector", passed: true, checks: results } });
    await new Promise(() => {});
  }
  if (new URLSearchParams(location.search).get("scope") === "keyboard") {
    await record("timeline tool keys are centrally routed and isolated from text input", checkTimelineToolKeys);
    await restorePreview();
    if (new URLSearchParams(location.search).has("hold")) {
      await selectCanvasTool("Schneiden");
      await invoke("benchmark_progress", { result: { keyboardScreenshot: true } });
      await new Promise(() => {});
    }
    await invoke("benchmark_result", { result: { suite: "keyboard", passed: true, checks: results } });
    await new Promise(() => {});
  }
  await record("preview options have one transport and editable custom resolution", async () => {
    click(button("Vorschauoptionen"));
    await until(() => document.querySelector('[aria-label="Vorschauauflösung"]')?.disabled === false);
    assert(document.querySelectorAll('button[aria-label="Erster Frame"]').length === 1, "Duplicate transport");
    click(document.querySelector('[aria-label="Vorschauauflösung"]'));
    await until(() => [...document.querySelectorAll('[role="option"]')].some((option) => option.textContent === "Benutzerdefiniert"));
    click([...document.querySelectorAll('[role="option"]')].find((option) => option.textContent === "Benutzerdefiniert"));
    await until(() => document.querySelector('[aria-label="Benutzerdefinierte Vorschauskalierung"]')?.disabled === false);
    await ready();
    const scale = document.querySelector('[aria-label="Benutzerdefinierte Vorschauskalierung"]');
    const targetFactor = scale.textContent.trim() === "1:40" ? 1 : 40;
    click(scale);
    await until(() => [...document.querySelectorAll('[role="option"]')].some((option) => option.textContent === `1:${targetFactor}`));
    click([...document.querySelectorAll('[role="option"]')].find((option) => option.textContent === `1:${targetFactor}`));
    await ready();
    const settings = await engineCall("playback.settings.get", { shortcut: "spacebar" });
    assert(settings.customResolution === targetFactor, "Custom factor not saved");
    await until(() => !document.querySelector('[role="listbox"]'));
    await nextUiCheck();
    (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await until(() => !document.querySelector('[role="dialog"][aria-label="Vorschauoptionen"]'));
    assert(!document.querySelector('.project-workspace [role="tab"]'), "Duplicate project action tabs");
  });
  await record("composition validates dimensions and preserves its name field across save and undo", async () => {
    const name = document.querySelector('.composition-settings-form input[aria-label="Kompositionsname"]');
    const width = document.querySelector('.composition-settings-form input[aria-label="Kompositionsbreite"]');
    assert(name && width, "Composition settings missing");
    input(width, "3");
    await Promise.resolve();
    width.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await until(() => document.querySelector('.composition-settings-form [role="alert"]'));
    assert((await engineCall("l8.snapshot")).comp.width === 640, "Invalid width reached engine");
    input(width, "640");
    input(name, "Grenzfall · 空");
    await Promise.resolve();
    name.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    assert((await engineCall("l8.snapshot")).comp.name === "Grenzfall · 空", "Name did not save");
    assert(document.querySelector('.composition-settings-form input[aria-label="Kompositionsname"]') === name, "Composition input remounted");
    click(button("Rückgängig"));
    await ready();
    assert(name.value === "UX verification", "Undo did not restore composition name");
  });
  await record("inspector input survives edit and seek", async () => {
    click(document.querySelector('.layer-name'));
    await ready();
    await until(() => document.querySelector('.property-panel input[aria-label="Deckkraft"]'));
    const field = document.querySelector('.property-panel input[aria-label="Deckkraft"]');
    field.focus();
    input(field, "64");
    await Promise.resolve();
    field.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    assert(field === document.querySelector('.property-panel input[aria-label="Deckkraft"]'), "Opacity remounted on edit");
    assert(field.value === "64", "Opacity did not save");
    click(button("Nächster Frame"));
    await ready();
    assert(field === document.querySelector('.property-panel input[aria-label="Deckkraft"]'), "Opacity remounted on seek");
  });
  await record("keyframes add, interpolate, delete and restore with undo", async () => {
    const findProperty = (node, path) => node?.path === path ? node : node?.children?.map((child) => findProperty(child, path)).find(Boolean);
    const opacity = async () => findProperty((await engineCall("l8.snapshot")).layer?.properties, "transform/opacity");
    click(button("Deckkraft Keyframe setzen"));
    await ready();
    assert((await opacity()).keys.length === 1, "First opacity key missing");
    click(button("Nächster Frame"));
    await ready();
    const field = document.querySelector('.property-panel input[aria-label="Deckkraft"]');
    input(field, "32");
    await Promise.resolve();
    field.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    assert((await opacity()).keys.length === 2, "Animated edit did not add a key");
    const disclosure = [...document.querySelectorAll('.keyframe-strip .motion-disclosure-trigger')].find((item) => item.textContent.includes("2 Keyframes"));
    assert(disclosure, "Keyframe controls missing");
    click(disclosure);
    await until(() => document.querySelector('button[aria-label^="Deckkraft Easy Ease"]'));
    click(document.querySelector('button[aria-label^="Deckkraft Easy Ease"]'));
    await ready();
    click(document.querySelector('button[aria-label^="Deckkraft Keyframe"][aria-label$="löschen"]'));
    await ready();
    assert((await opacity()).keys.length === 1, "Keyframe deletion failed");
    click(button("Rückgängig"));
    await ready();
    assert((await opacity()).keys.length === 2, "Undo did not restore the key");
  });
  await record("timeline tabs preserve zoom and search", async () => {
    const search = document.querySelector('input[aria-label="Ebenen suchen"]');
    input(search, "Title");
    await Promise.resolve();
    click(button("Timeline vergrößern"));
    click([...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === "Spuren"));
    await until(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent === "Spuren" && tab.getAttribute("aria-selected") === "true"));
    click([...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === "Ebenen"));
    await until(() => [...document.querySelectorAll('[role="tab"]')].some((tab) => tab.textContent === "Ebenen" && tab.getAttribute("aria-selected") === "true"));
    assert(document.querySelector('input[aria-label="Ebenen suchen"]') === search && search.value === "Title", "Timeline search lost");
    assert(document.querySelector('input[aria-label="Timeline-Zoom"]').value === "2", "Timeline zoom lost");
    input(search, "");
  });
  await record("track clip timing applies and undoes without replacing the focused input", async () => {
    click([...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === "Spuren"));
    await until(() => document.querySelector('input[aria-label="Clip-Anfang"]'));
    const field = document.querySelector('input[aria-label="Clip-Anfang"]');
    field.focus();
    input(field, "1");
    await Promise.resolve();
    field.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    const snapshot = await engineCall("l8.snapshot");
    assert(snapshot.comp.layers.find((layer) => layer.name === "Title").in === 1, "Clip timing not applied");
    assert(document.querySelector('input[aria-label="Clip-Anfang"]') === field, "Clip field remounted on save");
    assert(![...document.querySelectorAll('.track-timeline button')].some((item) => item.textContent.trim() === "Text"), "Duplicate text creation in track view");
    click(button("Rückgängig"));
    await ready();
    assert(document.querySelector('input[aria-label="Clip-Anfang"]') === field && field.value === "0", "Undo remounted or failed to refresh clip input");
    click([...document.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === "Ebenen"));
    await until(() => document.querySelector('.layer-timeline')?.closest('[role="tabpanel"]')?.getAttribute("data-state") === "active");
  });
  await record("layer creation menu dispatches to native engine", async () => {
    click(button("Neue Ebene"));
    await until(() => document.querySelector('[role="menuitem"]'));
    click([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === "Form"));
    await ready();
    await until(() => document.querySelectorAll('.layer-name').length === 2);
    const snapshot = await engineCall("l8.snapshot");
    assert(snapshot.comp.layers.some((layer) => layer.type === "Shape"), "Shape missing from engine");
  });
  await record("undo and redo preserve the editor workspace", async () => {
    const workspace = document.querySelector(".editor-workspace");
    click(button("Rückgängig"));
    await ready();
    await until(() => document.querySelectorAll(".layer-name").length === 1);
    click(button("Wiederholen"));
    await ready();
    await until(() => document.querySelectorAll(".layer-name").length === 2);
    assert(document.querySelector(".editor-workspace") === workspace, "Workspace remounted during history navigation");
  });
  await record("export starts in the background, stops, and reports an invalid destination", async () => {
    const duration = document.querySelector('.composition-settings-form input[aria-label="Kompositionsdauer"]');
    input(duration, "60");
    await Promise.resolve();
    duration.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    click(button("Export"));
    await until(() => document.querySelector('.export-dialog input[aria-label="Export Zielordner"]'));
    input(document.querySelector('input[aria-label="Export Zielordner"]'), "/tmp");
    input(document.querySelector('input[aria-label="Export Dateiname"]'), `l8-qa-${Date.now()}`);
    await Promise.resolve();
    await until(() => [...document.querySelectorAll(".export-dialog button")].some((item) => item.textContent === "Komposition exportieren" && !item.disabled));
    click(button("Komposition exportieren"));
    await until(() => [...document.querySelectorAll('.export-progress button')].some((item) => item.textContent === "Stoppen"));
    click(button("Stoppen"));
    await until(() => !document.querySelector('.export-progress progress'));
    const stopped = await engineCall("renderQueue.list");
    assert(!stopped.rendering, "Export still rendering after stop");
    await until(() => document.querySelector('input[aria-label="Export Zielordner"]')?.disabled === false);
    input(document.querySelector('input[aria-label="Export Zielordner"]'), UNWRITABLE_FOLDER);
    await Promise.resolve();
    await until(() => [...document.querySelectorAll(".export-dialog button")].some((item) => item.textContent === "Komposition exportieren" && !item.disabled));
    click(button("Komposition exportieren"));
    await until(() => document.querySelector('.export-dialog [role="alert"]') || document.querySelector('.editor-error'));
    (document.activeElement ?? document).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await until(() => !document.querySelector('.export-dialog'));
    input(duration, "5");
    await Promise.resolve();
    duration.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
  });
  await record("palette opens the existing composition and library controls without empty commands", async () => {
    click([...document.querySelectorAll('.layer-name')].find((item) => item.textContent === "Title"));
    await ready();
    await paletteCommand("comp.settings", "Einstellungen …");
    await until(() => document.activeElement === document.querySelector('input[aria-label="Kompositionsname"]'));
    assert(!document.querySelector('.shortcut-dialog'), "Duplicate composition settings dialog");
    assert(document.activeElement.tabIndex === 0, "Composition field left the tab order");
    for (const [id, label, kind] of [["effect.apply", "Effekt hinzufügen …", "Effekte"], ["anim.applyBuiltinPreset", "Animationsvorlage …", "Animationen"], ["effect.apply", "Effekt hinzufügen …", "Effekte"]]) {
      await paletteCommand(id, label);
      await until(() => document.activeElement === document.querySelector('input[aria-label="Effekte und Animationen suchen"]'));
      assert([...document.querySelectorAll('.effect-library-kinds button')].find((item) => item.textContent === kind)?.getAttribute("aria-pressed") === "true", `Wrong library kind for ${id}`);
      await ready();
    }
    click([...document.querySelectorAll('[role="tab"]')].find((item) => item.textContent === "Eigenschaften"));
  });
  await record("effects apply, reset, duplicate, remove and undo by instance", async () => {
    click([...document.querySelectorAll('.layer-name')].find((item) => item.textContent === "Title"));
    await ready();
    openEffectsTab();
    await until(() => document.querySelector('input[aria-label="Effekte und Animationen suchen"]'));
    input(document.querySelector('input[aria-label="Effekte und Animationen suchen"]'), "Gaussian Blur");
    await until(() => document.querySelector('.effect-library-entry[aria-label="Gaussian Blur"]'));
    click(document.querySelector('.effect-library-entry[aria-label="Gaussian Blur"]'));
    await until(() => [...document.querySelectorAll('.effect-library-detail button')].some((item) => item.textContent === "Effekt anwenden" && !item.disabled));
    click(button("Effekt anwenden"));
    await ready();
    const findEffects = (node) => node?.path === "effects" ? node : node?.children?.map(findEffects).find(Boolean);
    const effects = async () => findEffects((await engineCall("l8.snapshot")).layer?.properties).children;
    assert((await effects()).length === 1, "Effect was not applied");
    click(button("Parameter bearbeiten"));
    await until(() => document.querySelector('.property-panel .motion-disclosure-trigger')?.closest('[role="tabpanel"]')?.getAttribute("data-state") === "active");
    const disclosure = [...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find((item) => item.textContent.trim() === "›Effekte");
    assert(disclosure, "Applied effects group missing");
    click(disclosure);
    await until(() => document.querySelector('button[aria-label="Gaussian Blur bearbeiten"]'));
    const openAction = async (name) => {
      await until(() => !document.querySelector('[role="menu"]') && document.querySelector('button[aria-label="Gaussian Blur bearbeiten"]')?.disabled === false);
      await nextUiCheck();
      click(document.querySelector('button[aria-label="Gaussian Blur bearbeiten"]'));
      await until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => item.textContent === name));
      click([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === name));
      await ready();
    };
    await openAction("Duplizieren");
    assert((await effects()).length === 2, "Effect duplication failed");
    const effectDisclosure = [...document.querySelectorAll('.property-panel .motion-disclosure-trigger')].find((item) => item.textContent.trim() === "›Gaussian Blur");
    click(effectDisclosure);
    await until(() => document.querySelector('input[aria-label="Unschärfe"]'));
    const blur = document.querySelector('input[aria-label="Unschärfe"]');
    input(blur, "10");
    await Promise.resolve();
    blur.closest("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await ready();
    assert(blur.value === "10", "Blur parameter did not save");
    await openAction("Zurücksetzen");
    assert(blur.value === "0", "Effect reset failed");
    await openAction("Entfernen");
    assert((await effects()).length === 1, "Effect removal affected the wrong count");
    click(button("Rückgängig"));
    await ready();
    assert((await effects()).length === 2, "Effect removal undo failed");
    if (new URLSearchParams(location.search).get("pause") === "effect-menu") {
      click(document.querySelector('button[aria-label="Gaussian Blur bearbeiten"]'));
      await until(() => document.querySelector('[role="menuitem"]'));
      await restorePreview();
      await invoke("benchmark_progress", { result: { effectMenuScreenshot: true } });
      await new Promise(() => {});
    }
  });
  await record("all creation menu layer types are undoable", async () => {
    const expected = [["Text", "Text"], ["Farbfläche", "Solid"], ["Null-Objekt", "Null"], ["Kamera", "Camera"], ["Licht", "Light"]];
    const initial = (await engineCall("l8.snapshot")).comp.layers.length;
    for (const [label, type] of expected) {
      click(button("Neue Ebene"));
      await until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => item.textContent === label));
      click([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === label));
      await ready();
      const snapshot = await engineCall("l8.snapshot");
      assert(snapshot.comp.layers.length === initial + 1 && snapshot.comp.layers.some((layer) => layer.type === type), `Layer creation failed: ${label}`);
      click(button("Rückgängig"));
      await ready();
      assert((await engineCall("l8.snapshot")).comp.layers.length === initial, `Layer undo failed: ${label}`);
    }
  });
  await record("layer switches update the engine and undo individually", async () => {
    click([...document.querySelectorAll('.layer-name')].find((item) => item.textContent === "Title"));
    await ready();
    const switches = [["Sichtbarkeit", "video"], ["Solo", "solo"], ["Sperren", "locked"], ["Schüchtern", "shy"], ["Transformationen falten", "collapse"], ["Beste Qualität", "quality"], ["Effekte aktivieren", "effects"], ["Frame-Überblendung", "frame_blend"], ["Bewegungsunschärfe", "motion_blur"], ["Einstellungsebene", "adjustment"], ["3D-Ebene", "three_d"]];
    for (const [label, field] of switches) {
      const before = (await engineCall("l8.snapshot")).comp.layers.find((layer) => layer.name === "Title").switches[field];
      click(button(`${label}: Title`));
      await ready();
      assert((await engineCall("l8.snapshot")).comp.layers.find((layer) => layer.name === "Title").switches[field] !== before, `Switch did not change: ${label}`);
      click(button("Rückgängig"));
      await ready();
      assert((await engineCall("l8.snapshot")).comp.layers.find((layer) => layer.name === "Title").switches[field] === before, `Switch undo failed: ${label}`);
    }
  });
  await record("all 24 quick animation combinations apply and undo, with end-frame recovery", async () => {
    const initialLayers = (await engineCall("l8.snapshot")).comp.layers.map((layer) => layer.id);
    click(button("Neue Ebene"));
    await until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => item.textContent === "Farbfläche"));
    click([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent === "Farbfläche"));
    await ready();
    const solid = (await engineCall("l8.snapshot")).comp.layers.find((layer) => !initialLayers.includes(layer.id) && layer.type === "Solid");
    assert(solid, "Visible animation fixture missing");
    click([...document.querySelectorAll('.layer-name')].find((item) => item.textContent === solid.name));
    await ready();
    await paletteCommand("anim.applyBuiltinPreset", "Animationsvorlage …");
    await until(() => document.querySelector('.motion-preset-apply'));
    click(button("Erster Frame"));
    await ready();
    const find = (node, path) => node?.path === path ? node : node?.children?.map((child) => find(child, path)).find(Boolean);
    const property = async (path) => find((await engineCall("l8.snapshot")).layer?.properties, path);
    const opacity = () => property("transform/opacity");
    const position = (await property("transform/position")).value;
    const scale = (await property("transform/scale")).value;
    assert(await purplePixelsAt(0) > 0, "Animation fixture must have visible rendered pixels");
    for (const name of ["Sanft", "Von unten", "Von links", "Zoom"]) for (const direction of ["Einblenden", "Ausblenden"]) for (const duration of [0.3, 0.6, 1]) {
      const card = [...document.querySelectorAll('.motion-preset-card')].find((item) => item.lastElementChild?.textContent === name);
      await until(() => card && !card.disabled && !document.querySelector('.motion-preset-apply').disabled);
      click(card);
      click(button(direction));
      click(button(`${duration.toLocaleString("de-DE")} s`));
      await until(() => card.getAttribute("aria-pressed") === "true" && button(direction).getAttribute("aria-pressed") === "true" && button(`${duration.toLocaleString("de-DE")} s`).getAttribute("aria-pressed") === "true");
      click(button("Animation anwenden"));
      await ready();
      const keys = (await opacity()).keys ?? [];
      assert(keys.length === 2 && keys[0].time === 0 && Math.abs(keys[1].time - duration) < 1e-6, `Wrong key times: ${name}/${direction}/${duration}`);
      assert(keys[0].value === (direction === "Einblenden" ? 0 : 100) && keys[1].value === (direction === "Einblenden" ? 100 : 0), `Wrong opacity direction: ${name}/${direction}`);
      if (name !== "Sanft") {
        const scalePreset = name === "Zoom";
        const base = scalePreset ? scale : position;
        const hidden = scalePreset ? base.map((value) => value * 0.8) : base.map((value, index) => index === (name === "Von unten" ? 1 : 0) ? value + (name === "Von unten" ? 48 : -48) : value);
        const motionKeys = (await property(scalePreset ? "transform/scale" : "transform/position")).keys;
        assert(motionKeys?.length === 2 && JSON.stringify(motionKeys[0].value) === JSON.stringify(direction === "Einblenden" ? hidden : base) && JSON.stringify(motionKeys[1].value) === JSON.stringify(direction === "Einblenden" ? base : hidden), `Wrong motion values: ${name}/${direction}`);
      }
      const firstPixels = await purplePixelsAt(0);
      const lastPixels = await purplePixelsAt(duration);
      assert(direction === "Einblenden" ? firstPixels === 0 && lastPixels > 0 : firstPixels > 0 && lastPixels === 0, `Rendered pixels do not match the animation: ${name}/${direction}/${duration}`);
      assert((await engineCall("l8.snapshot")).project.time === 0, "Frame verification changed the editor time");
      click(button("Rückgängig"));
      await ready();
      assert(((await opacity()).keys ?? []).length === 0, `Animation did not undo in one step: ${name}`);
      await invoke("benchmark_progress", { result: { preset: name, direction, duration, passed: true } });
    }
    click(button("Letzter Frame"));
    await ready();
    await until(() => !document.querySelector('.motion-preset-apply').disabled);
    click(button("Animation anwenden"));
    await until(() => document.querySelector('.motion-presets [role="alert"]'));
    assert(((await opacity()).keys ?? []).length === 0, "Invalid end-frame animation edited the layer");
    click(button("Erster Frame"));
    await ready();
    click(button("Animation anwenden"));
    await ready();
    assert(!document.querySelector('.motion-presets [role="alert"]') && (await opacity()).keys.length === 2, "Animation did not recover after moving the playhead");
    click(button("Rückgängig"));
    await ready();
    if (new URLSearchParams(location.search).get("pause") === "animations") {
      await restorePreview();
      await invoke("benchmark_progress", { result: { animationsScreenshot: true } });
      await new Promise(() => {});
    }
    click(button("Rückgängig"));
    await ready();
    assert((await engineCall("l8.snapshot")).comp.layers.length === initialLayers.length, "Animation fixture was not removed by undo");
  });
  await record("timeline tool keys are centrally routed and isolated from text input", checkTimelineToolKeys);
  const fixture = new URLSearchParams(location.search).get("fixture");
  if (fixture) await record("tracking chooses a source, validates size, and cancels", async () => {
    await engineCall("file.import", { paths: [fixture], addToComp: true });
    const snapshot = await engineCall("l8.snapshot");
    const title = snapshot.comp.layers.find((layer) => layer.name === "Title");
    const footage = snapshot.comp.layers.find((layer) => layer.type === "Footage");
    assert(title && footage, "Tracking source import failed");
    await engineCall("layer.select", { layers: [title.id] });
    click(button("Nächster Frame"));
    await ready();
    click(button("Werkzeuge"));
    await until(() => document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));
    click(document.querySelector('[role="menuitemradio"][aria-label="Bewegung verfolgen"]'));
    await until(() => document.querySelector('.canvas-viewport[data-tool="track"]'));
    const source = (await engineCall("l8.snapshot")).viewer.find((layer) => layer.id === footage.id);
    const point = source.quad.reduce((total, corner) => [total[0] + corner[0] / 4, total[1] + corner[1] / 4], [0, 0]);
    const stage = document.querySelector('.canvas-stage').getBoundingClientRect();
    document.querySelector('.canvas-viewport').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, button: 0, clientX: stage.left + point[0] / snapshot.comp.width * stage.width, clientY: stage.top + point[1] / snapshot.comp.height * stage.height }));
    await until(() => document.querySelector('.canvas-tracking-panel'));
    const size = document.querySelector('input[aria-label="Größe des Tracking-Details"]');
    input(size, "7");
    await until(() => [...document.querySelectorAll('.canvas-tracking-panel button')].some((item) => item.textContent === "Bewegung übernehmen" && item.disabled));
    input(size, "32");
    await Promise.resolve();
    if (new URLSearchParams(location.search).has("hold")) {
      await restorePreview();
      await invoke("benchmark_progress", { result: { suite: "ux", trackingScreenshot: true } });
      await new Promise(() => {});
    }
    click(button("Abbrechen"));
    await until(() => !document.querySelector('.canvas-tracking-panel'));
    click(button("Werkzeuge"));
    await until(() => document.querySelector('[role="menuitemradio"][aria-label="Auswählen"]'));
    click(document.querySelector('[role="menuitemradio"][aria-label="Auswählen"]'));
    await until(() => document.querySelector('.canvas-viewport[data-tool="select"]'));
  });
  if (new URLSearchParams(location.search).has("hold")) {
    await restorePreview();
    await invoke("benchmark_progress", { result: { suite: "ux", readyForScreenshot: true } });
    await new Promise(() => {});
  }
  await record("project remains visible after closing composition", async () => {
    const project = document.querySelector(".project-workspace");
    click(button("L8-Menü"));
    await until(() => document.querySelector('[role="dialog"][aria-label="L8-Menü"]'));
    click([...document.querySelectorAll('.l8-command-menu [role="tab"]')].find((tab) => tab.textContent === "Komposition"));
    await until(() => [...document.querySelectorAll('.l8-command-menu [role="tab"]')].some((tab) => tab.textContent === "Komposition" && tab.getAttribute("aria-selected") === "true"));
    const close = [...document.querySelectorAll('.l8-command-menu button')].find((item) => item.textContent?.includes("Komposition schließen"));
    assert(close && !close.disabled, "Close composition unavailable");
    click(close);
    await until(() => !document.querySelector(".canvas-stage"));
    await ready();
    assert(document.querySelector('.project-workspace') === project, "Project workspace disappeared or remounted");
    assert(!document.querySelector('.composition-welcome'), "Unexpected welcome screen");
  });
  await restorePreview();
  await invoke("benchmark_result", { result: { suite: "ux", passed: true, checks: results } });
} catch (error) {
  try { await engineCall("renderQueue.stop"); } catch { /* Preserve the original failure if no render job exists. */ }
  try { await restorePreview(); } catch (restoreError) { error = new Error(`${error}; restoring preview settings failed: ${restoreError}`); }
  await invoke("benchmark_progress", { result: { suite: "ux", passed: false, checks: results, error: String(error), stack: (error.cause ?? error).stack, screen: document.body.innerText.slice(0, 1000) } });
  if (new URLSearchParams(location.search).has("debug")) await new Promise(() => {});
  await invoke("benchmark_result", { result: { suite: "ux", passed: false, checks: results, error: String(error) } });
}
