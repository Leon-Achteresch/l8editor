import { create } from "zustand";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioSkill, StudioSkillPreview, StudioSkillsState } from "../types/studio-skill";
import { addStudioSkill, enableStudioSkill, loadStudioSkills, previewStudioSkill, removeStudioSkill, updateStudioSkill } from "./skill-client";

const UP_TO_DATE = "Dieser Skill ist auf dem neuesten Stand.";

function withSkill(skills: StudioSkill[], skill: StudioSkill) {
  return [...skills.filter((known) => known.name !== skill.name), skill].toSorted((left, right) => left.name.localeCompare(right.name));
}

export const useStudioSkills = create<StudioSkillsState>()((set, get) => {
  async function show(loading: Promise<StudioSkillPreview | null>) {
    set({ busy: true });
    try {
      const preview = await loading;
      if (!get().open) return;
      if (preview) set({ preview });
      else toast.info(UP_TO_DATE);
    } catch (cause) { toast.error(errorMessage(cause, "Der Skill konnte nicht geladen werden.")); }
    finally { set({ busy: false }); }
  }

  return {
    skills: [],
    status: "loading",
    error: null,
    open: false,
    preview: null,
    busy: false,
    load: async () => {
      try { set({ skills: await loadStudioSkills(), status: "ready", error: null }); }
      catch (cause) { set({ status: "failed", error: errorMessage(cause, "Die Skills konnten nicht geladen werden.") }); }
    },
    setOpen: (open) => {
      set({ open, preview: null });
      if (open) void get().load();
    },
    look: (source) => show(previewStudioSkill(source)),
    lookForUpdate: (name) => show(updateStudioSkill(name)),
    back: () => set({ preview: null }),
    enable: async (name, enabled) => {
      const known = get().skills.find((skill) => skill.name === name);
      if (!known) return;
      set((state) => ({ skills: withSkill(state.skills, { ...known, enabled }) }));
      try { await enableStudioSkill(name, enabled); }
      catch (cause) {
        set((state) => ({ skills: withSkill(state.skills, known) }));
        toast.error(errorMessage(cause, "Der Skill ließ sich nicht umschalten."));
      }
    },
    remove: async (name) => {
      try {
        await removeStudioSkill(name);
        set((state) => ({ skills: state.skills.filter((skill) => skill.name !== name) }));
      } catch (cause) { toast.error(errorMessage(cause, "Der Skill konnte nicht entfernt werden.")); }
    },
    add: async (preview) => {
      const skill = await addStudioSkill(preview);
      set((state) => ({ skills: withSkill(state.skills, skill) }));
      return skill;
    },
  };
});
