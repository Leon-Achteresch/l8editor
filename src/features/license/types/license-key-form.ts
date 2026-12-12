export interface LicenseKeyFormProps {
  busy: boolean;
  error: string | null;
  onActivate: (key: string) => void;
  onLoadFile: () => void;
}
