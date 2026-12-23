import type { Chapters, CompMarker } from "../types/markers";

const BEAT_COMMENT = "Takt";
const SHORTEST_CHAPTER = 10;
const FEWEST_CHAPTERS = 3;

export const isBeatMarker = (marker: CompMarker) => marker.comment === BEAT_COMMENT;

function chapterTime(seconds: number, long: boolean) {
  const whole = Math.floor(seconds + 0.001);
  const pad = (value: number) => String(value).padStart(2, "0");
  const minutes = Math.floor(whole / 60);
  return long ? `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(whole % 60)}` : `${pad(minutes)}:${pad(whole % 60)}`;
}

export function youtubeChapters(markers: CompMarker[], duration: number): Chapters {
  const named = markers.filter((marker) => marker.comment.trim() && !isBeatMarker(marker) && marker.time >= 0 && marker.time < duration)
    .map((marker) => ({ time: marker.time, name: marker.comment.trim().split(/\s*\n\s*/)[0] })).sort((a, b) => a.time - b.time);
  if (!named.length) return { text: "", count: 0, problem: "Gib mindestens einem Marker einen Namen." };
  const chapters = named[0].time < 1 ? [{ ...named[0], time: 0 }, ...named.slice(1)] : [{ time: 0, name: "Start" }, ...named];
  const long = duration >= 3600;
  const ends = [...chapters.slice(1).map((chapter) => chapter.time), duration];
  const problem = chapters.length < FEWEST_CHAPTERS ? `YouTube zeigt Kapitel erst ab ${FEWEST_CHAPTERS} Einträgen.`
    : chapters.some((chapter, index) => ends[index] - chapter.time < SHORTEST_CHAPTER) ? `YouTube verlangt mindestens ${SHORTEST_CHAPTER} Sekunden je Kapitel.` : null;
  return { text: chapters.map((chapter) => `${chapterTime(chapter.time, long)} ${chapter.name}`).join("\n"), count: chapters.length, problem };
}
