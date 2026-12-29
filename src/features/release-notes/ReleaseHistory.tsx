import { formatReleaseDate } from "./lib/format-release-date";
import { ReleaseNotes } from "./ReleaseNotes";
import type { ReleaseHistoryProps } from "./types/whats-new";
import "./release-notes.css";

export function ReleaseHistory({ releases }: ReleaseHistoryProps) {
  return <div className="release-notes">
    {releases.map((release) => <article key={release.version} aria-label={`Version ${release.version}`}>
      <h4>Version {release.version}<time dateTime={release.date}>{formatReleaseDate(release.date)}</time></h4>
      <ReleaseNotes release={release} />
    </article>)}
  </div>;
}
