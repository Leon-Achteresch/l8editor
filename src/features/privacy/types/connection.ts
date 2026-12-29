import type { GlossaryId } from "@/components/glossary/types/glossary";
import type { SettingId } from "@/features/settings/types/setting";

export interface Connection {
  id: string;
  title: string;
  when: string;
  to: string;
  sends: string;
  hosts: readonly string[];
  setting?: SettingId;
  term?: GlossaryId;
}
