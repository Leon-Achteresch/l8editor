import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { useLicense } from "@/features/license/hooks/use-license";
import { hasPro } from "@/features/license/lib/license";
import { useProjectCompositions } from "../../project/hooks/use-project-compositions";
import { chooseExportFolder } from "../../export/lib/export-destination";
import { parseCsv } from "../lib/parse-csv";
import { planVariants, queueVariants } from "../lib/variant-plan";
import { DEFAULT_VARIANT_FORMAT } from "../lib/variant-formats";
import type { CsvTable } from "../types/csv-table";
import type { VariantRequest, VariantsDialogProps } from "../types/variants";

export function useVariants({ open, project, comp, onOpenChange }: VariantsDialogProps) {
  const [chosenTemplate, setTemplate] = useState(0);
  const template = chosenTemplate || comp?.id || 0;
  const [table, setTable] = useState<CsvTable | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [folder, setFolder] = useState("");
  const [format, setFormat] = useState(DEFAULT_VARIANT_FORMAT);
  const [acceptedRequest, setAcceptedRequest] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const license = useLicense();
  const compositions = useProjectCompositions(project?.items);
  const templateOptions = useMemo(() => compositions.map(item => ({ value: item.id, label: item.name })), [compositions]);
  const request: VariantRequest | null = table && template
    ? { comp: template, folder: folder.trim(), format, columns: table.headers, rows: table.rows }
    : null;
  const plan = useQuery({
    queryKey: ["variants", "plan", request],
    queryFn: () => request ? planVariants(request) : Promise.reject(new Error("CSV fehlt.")),
    enabled: open && request !== null,
    retry: false,
  });
  const queue = useMutation({
    mutationFn: queueVariants,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["engine", "render-queue"] });
      onOpenChange(false);
    },
  });
  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setTable(parseCsv(await file.text()));
      setFileError(null);
    } catch (cause) {
      setTable(null);
      setFileError(errorMessage(cause, "CSV nicht lesbar."));
    }
  };
  const chooseFolder = async () => {
    try {
      const path = await chooseExportFolder();
      if (path) setFolder(path);
    } catch (cause) {
      setFileError(errorMessage(cause, "Ordner nicht wählbar."));
    }
  };
  const requestKey = JSON.stringify(request);
  const acceptWarnings = acceptedRequest === requestKey;
  const setAcceptWarnings = (accepted: boolean) => setAcceptedRequest(accepted ? requestKey : null);
  const data = plan.data;
  const warnings = data?.rows.some(row => row.warnings.length > 0) ?? false;
  const blocked = !data || data.problems.length > 0 || data.rows.some(row => row.errors.length > 0);
  const locked = license.status ? !hasPro(license.status) : false;
  const canQueue = Boolean(request) && !blocked && (!warnings || acceptWarnings) && !locked && !queue.isPending && !plan.isFetching;
  return {
    template,
    setTemplate,
    templateOptions,
    table,
    fileError,
    loadFile,
    folder,
    setFolder,
    chooseFolder,
    format,
    setFormat,
    plan: data,
    planError: plan.isError ? errorMessage(plan.error, "Prüfung fehlgeschlagen.") : null,
    warnings,
    acceptWarnings,
    setAcceptWarnings,
    locked,
    canQueue,
    pending: queue.isPending,
    queueError: queue.isError ? errorMessage(queue.error, "Einreihen fehlgeschlagen.") : null,
    start: () => { if (canQueue && request) queue.mutate({ ...request, acceptWarnings }); },
  };
}
