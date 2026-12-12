import { EXPORT_FORMATS } from "../../export/lib/export-settings";

const VARIANT_FORMAT_IDS = new Set(["h264", "prores", "webm"]);

export const VARIANT_FORMATS = EXPORT_FORMATS.filter(format => VARIANT_FORMAT_IDS.has(format.id)).map(format => ({ value: format.id, label: format.label }));
