export interface RenderQueueItemMenuProps {
  name: string;
  disabled: boolean;
  status?: string;
  onSetQueued: (queued: boolean) => void;
  onRetry: () => void;
  onRemove: () => void;
}
