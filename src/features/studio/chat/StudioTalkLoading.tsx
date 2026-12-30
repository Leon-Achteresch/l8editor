import { Skeleton } from "@/components/ui/skeleton";

export function StudioTalkLoading() {
  return <div className="studio-talk-loading">
    <p className="sr-only" role="status">Chat wird geladen …</p>
    <Skeleton data-part="request" />
    <Skeleton data-part="line" />
    <Skeleton data-part="line" />
    <Skeleton data-part="card" />
  </div>;
}
