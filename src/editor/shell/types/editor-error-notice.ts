export interface EditorErrorNoticeProps {
  error: string;
  onReport?: () => void;
  onDismiss?: () => void;
}
