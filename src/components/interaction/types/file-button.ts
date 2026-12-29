export interface FileButtonProps {
  label: string;
  text?: string;
  accept: string;
  disabled?: boolean;
  onFile: (file: File | undefined) => void;
}
