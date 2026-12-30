export interface StudioSkill {
  name: string;
  description: string;
  files: number;
  url: string;
  commit: string | null;
  license: string | null;
  installed: number;
  enabled: boolean;
}

export interface StudioSkillChoice {
  name: string;
  description: string | null;
  folder: string;
  source: string;
}

export interface StudioSkillFileText {
  path: string;
  text: string;
}

export interface StudioSkillChange {
  path: string;
  kind: "new" | "changed" | "removed";
  before: string | null;
  after: string | null;
}

export interface StudioSkillPreview {
  id: string;
  name: string;
  description: string;
  url: string;
  commit: string | null;
  license: string | null;
  files: StudioSkillFileText[];
  skipped: string[];
  installed: boolean;
  changes: StudioSkillChange[];
}

export interface StudioLookedSkill {
  skill: StudioSkillPreview | null;
  choices: StudioSkillChoice[];
  more: number;
}

export interface StudioFoundRepository {
  repository: string;
  description: string;
  stars: number;
  license: string | null;
  updated: string;
  url: string;
}

export interface StudioFoundOnline {
  words: string;
  repositories: StudioFoundRepository[];
  message: string | null;
}

export interface StudioSkillsState {
  skills: StudioSkill[];
  status: "loading" | "ready" | "failed";
  error: string | null;
  open: boolean;
  preview: StudioSkillPreview | null;
  choices: StudioSkillChoice[];
  more: number;
  text: string;
  found: StudioFoundOnline | null;
  busy: boolean;
  load: () => Promise<void>;
  setOpen: (open: boolean) => void;
  setText: (text: string) => void;
  find: () => Promise<void>;
  look: (source: string) => Promise<void>;
  lookForUpdate: (name: string) => Promise<void>;
  back: () => void;
  enable: (name: string, enabled: boolean) => Promise<void>;
  remove: (name: string) => Promise<void>;
  add: (preview: string) => Promise<void>;
}
