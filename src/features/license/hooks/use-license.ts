import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { activateLicense, importLicenseFile, readLicenseStatus } from "../lib/license";
import type { LicenseStatus } from "../types/license-status";

const LICENSE_KEY = ["license", "status"] as const;
const REFRESH_MS = 60 * 60 * 1000;

export function useLicense() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: LICENSE_KEY, queryFn: readLicenseStatus, retry: false, refetchInterval: REFRESH_MS });
  const store = (status: LicenseStatus | null) => { if (status) queryClient.setQueryData(LICENSE_KEY, status); };
  const activate = useMutation({ mutationFn: activateLicense, onSuccess: store });
  const load = useMutation({ mutationFn: importLicenseFile, onSuccess: store });
  const failed = activate.error ?? load.error;
  return {
    status: query.data,
    isPending: query.isPending,
    loadError: query.isError ? errorMessage(query.error, "Lizenzstatus nicht lesbar.") : null,
    activateError: failed ? errorMessage(failed, "Lizenz nicht aktiviert.") : null,
    busy: activate.isPending || load.isPending,
    activate: (key: string) => { load.reset(); activate.mutate(key); },
    loadFile: () => { activate.reset(); load.mutate(); },
  };
}
