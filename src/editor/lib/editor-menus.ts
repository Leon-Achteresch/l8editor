export const EDITOR_MENUS = [
  { label: "Datei", commands: ["file.newProject", "file.open", "file.save", "file.saveAs", "file.import", "file.importTimeline", "file.exportTimeline", "file.openDemoProject"] },
  { label: "Bearbeiten", commands: ["edit.undo", "edit.redo", "edit.cut", "edit.copy", "edit.paste", "edit.duplicate", "edit.clear", "edit.selectAll", "edit.history"] },
  { label: "Komposition", commands: ["comp.new", "comp.settings", "comp.reframe", "comp.addMarker", "markers.list", "comp.deleteAllMarkers", "renderQueue.add", "comp.saveFrameAs", "variants.queue", "comp.close"] },
  { label: "Ebene", commands: ["layer.newText", "layer.newSolid", "layer.newShape", "layer.newNull", "layer.newCamera", "layer.newLight", "text.captionStyle", "layer.rename", "layer.precompose", "edit.splitLayer"] },
  { label: "Clip", commands: ["clip.trimStart", "clip.trimEnd", "clip.splitAll", "clip.rippleDelete", "clip.closeGaps", "clip.selectFrom", "clip.group", "clip.ungroup", "clip.pasteAttributes", "clip.speedRamp"] },
  { label: "Ton", commands: ["audio.normalize", "audio.duck", "clip.removeSilences", "audio.markBeats"] },
  { label: "Effekt", commands: ["color.adjust", "color.compare", "color.reset", "effect.applyLast", "effect.copy", "effect.paste", "effect.removeAll"] },
  { label: "Animation", commands: ["transition.applyDefault", "transition.remove", "keys.easyEase", "keys.easyEaseIn", "keys.easyEaseOut", "keys.delete", "keys.copy", "keys.paste", "keys.smooth", "keys.wiggle", "keys.audioToKeyframes"] },
  { label: "Ansicht", commands: ["view.zoomIn", "view.zoomOut", "view.grid"] },
] as const;
