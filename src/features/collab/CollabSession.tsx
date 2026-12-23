import { CollabDialog } from "./CollabDialog";
import { CollabNotice } from "./CollabNotice";
import { FollowNotice } from "./FollowNotice";
import { useCollabEvents } from "./hooks/use-collab-events";
import { useFollow } from "./hooks/use-follow";
import { useOwnPresence } from "./hooks/use-own-presence";
import type { CollabHostProps } from "./types/view";
import "./collab.css";

export default function CollabSession(props: CollabHostProps) {
  useCollabEvents();
  useOwnPresence(props);
  const followed = useFollow(props);
  return <>
    <CollabDialog />
    <CollabNotice execute={props.execute} />
    {followed && <FollowNotice person={followed} />}
  </>;
}
