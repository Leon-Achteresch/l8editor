export interface StudioSkillSource {
  url: string;
  commit: string | null;
  license: string | null;
  installed: number;
}

export interface StudioSkill {
  name: string;
  description: string;
  enabled: boolean;
  files: string[];
  source: StudioSkillSource;
}

export interface StudioFoundSkill {
  name: string;
  description: string;
  source: string;
}

export interface StudioSkillFileText {
  path: string;
  bytes: number;
  text: string;
  before: string | null;
}

export interface StudioSkillPreview {
  id: string;
  name: string;
  description: string;
  url: string;
  commit: string | null;
  license: string | null;
  files: StudioSkillFileText[];
}

export interface StudioSkillsState {
  skills: StudioSkill[];
  status: "loading" | "ready" | "failed";
  error: string | null;
  open: boolean;
  preview: StudioSkillPreview | null;
  busy: boolean;
  load: () => Promise<void>;
  setOpen: (open: boolean) => void;
  look: (source: string) => Promise<void>;
  lookForUpdate: (name: string) => Promise<void>;
  back: () => void;
  enable: (name: string, enabled: boolean) => Promise<void>;
  remove: (name: string) => Promise<void>;
  add: (preview: string) => Promise<StudioSkill>;
}
