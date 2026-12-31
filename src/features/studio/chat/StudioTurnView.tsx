import { memo, useState } from "react";
import { formatDuration } from "./lib/format-duration";
import { STOPPED_LABEL } from "./lib/studio-turns";
import { StudioRequestBubble } from "./StudioRequestBubble";
import { StudioTurnItemView } from "./StudioTurnItemView";
import { StudioVersionCard } from "./StudioVersionCard";
import type { StudioTurnViewProps } from "./types/studio-chat-props";

const TIME = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });

export const StudioTurnView = memo(function StudioTurnView({ turn, currentVersion, changedVersion, changeNote, openCard, queuedAnswer, locked }: StudioTurnViewProps) {
  const { request, items, answer, versions, running } = turn;
  const [live] = useState(running);
  const asks = items.some((item) => item.kind === "card" && item.call.id === openCard);
  const complete = items.length > 0 && items.at(-1)?.kind !== "work" && !items.some((item) => item.kind === "note" && item.text === STOPPED_LABEL);
  return <article className="studio-turn" data-turn={turn.key} data-running={running || undefined} data-live={live || undefined}>
    {request && <StudioRequestBubble request={request} />}
    {items.length > 0 && <div className="studio-answer">
      <h3 className="sr-only">KI</h3>
      {items.map((item) => <StudioTurnItemView key={item.key} item={item} turn={turn} openCard={openCard} queuedAnswer={queuedAnswer} />)}
    </div>}
    {versions.map((version) => <StudioVersionCard key={version.id} version={version} current={version.id === currentVersion} note={version.id === changedVersion ? changeNote : null} locked={locked} />)}
    {answer && !running && !asks && <p className="studio-done">{complete && "Fertig um "}<time dateTime={new Date(answer.finishedAt).toISOString()}>{TIME.format(answer.finishedAt)}</time> · {formatDuration(answer.finishedAt - answer.startedAt)}</p>}
  </article>;
});
