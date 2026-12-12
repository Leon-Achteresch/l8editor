export const TIMELINE_FORMATS = [
  { value: "xml", label: "Final Cut Pro XML (.xml)", extension: "xml" },
  { value: "fcpxml", label: "FCPXML (.fcpxml)", extension: "fcpxml" },
  { value: "otio", label: "OpenTimelineIO (.otio)", extension: "otio" },
  { value: "edl", label: "CMX 3600 EDL (.edl)", extension: "edl" },
  { value: "aaf", label: "AAF (.aaf)", extension: "aaf" },
  { value: "omf", label: "OMF (.omf)", extension: "omf" },
];

export const DEFAULT_TIMELINE_FORMAT = "otio";

export const TIMELINE_PRERENDER_OPTIONS = [
  { value: "none", label: "Weglassen" },
  { value: "unsupported", label: "Als ProRes 4444 vorrendern" },
];

export const DEFAULT_TIMELINE_PRERENDER = "none";

export function timelineExtension(format: string) {
  return TIMELINE_FORMATS.find(option => option.value === format)?.extension ?? DEFAULT_TIMELINE_FORMAT;
}
