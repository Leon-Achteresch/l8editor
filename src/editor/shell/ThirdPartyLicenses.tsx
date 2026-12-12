import { Spinner } from "@/components/ui/spinner";
import { useThirdPartyReport } from "./hooks/use-third-party-report";

export function ThirdPartyLicenses() {
  const { text, error } = useThirdPartyReport();
  if (error) return <p role="alert">{error}</p>;
  if (text === null) return <p role="status"><Spinner aria-hidden="true" />Wird geladen …</p>;
  return <pre>{text}</pre>;
}
