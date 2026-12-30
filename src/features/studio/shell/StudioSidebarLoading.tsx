import { Skeleton } from "@/components/ui/skeleton";

const WIDTHS = ["42%", "78%", "64%", "36%", "70%"] as const;

export function StudioSidebarLoading() {
  return <div className="studio-sidebar-loading">
    <p className="sr-only" role="status">Chats werden geladen …</p>
    {WIDTHS.map((width) => <Skeleton key={width} style={{ width }} />)}
  </div>;
}
