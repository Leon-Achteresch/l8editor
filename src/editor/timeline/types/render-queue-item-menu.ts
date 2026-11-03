export interface RenderQueueItemMenuProps {
  name: string;
  disabled: boolean;
  retryable: boolean;
  onRetry: () => void;
  onRemove: () => void;
}
