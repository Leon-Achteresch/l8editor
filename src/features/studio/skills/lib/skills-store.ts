import { create } from "zustand";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import type { StudioLookedSkill, StudioSkill, StudioSkillsState } from "../types/studio-skill";
import { addStudioSkill, enableStudioSkill, findStudioSkills, loadStudioSkills, previewStudioSkill, removeStudioSkill, updateStudioSkill } from "./skill-client";

const UP_TO_DATE = "Dieser Skill ist auf dem neuesten Stand.";
const NOTHING_THERE = "Unter diesem Link liegt kein Skill.";

function withSkill(skills: StudioSkill[], skill: StudioSkill) {
  return [...skills.filter((known) => known.name !== skill.name), skill].toSorted((left, right) => left.name.localeCompare(right.name));
}

export const useStudioSkills = create<StudioSkillsState>()((set, get) => {
  async function show(loading: Promise<StudioLookedSkill>, nothing: string) {
    set({ busy: true });
    try {
      const { skill, choices, more } = await loading;
      if (!get().open) return;
      if (skill || choices.length) set(skill ? { preview: skill } : { preview: null, choices, more });
      else toast.info(nothing);
    } catch (cause) { toast.error(errorMessage(cause, "Der Skill konnte nicht geladen werden.")); }
    finally { set({ busy: false }); }
  }

  return {
    skills: [],
    status: "loading",
    error: null,
    open: false,
    preview: null,
    choices: [],
    more: 0,
    text: "",
    found: null,
    busy: false,
    load: async () => {
      try { set({ skills: await loadStudioSkills(), status: "ready", error: null }); }
      catch (cause) { set({ status: "failed", error: errorMessage(cause, "Die Skills konnten nicht geladen werden.") }); }
    },
    setOpen: (open) => {
      set({ open, preview: null, choices: [], text: "", found: null });
      if (open) void get().load();
    },
    setText: (text) => set({ text }),
    find: async () => {
      const words = get().text.trim();
      if (!words || get().busy) return;
      set({ busy: true });
      try {
        const found = await findStudioSkills(words);
        if (get().open) set({ found });
      } catch (cause) { toast.error(errorMessage(cause, "Die Suche im Web hat nicht geklappt.")); }
      finally { set({ busy: false }); }
    },
    look: (source) => show(previewStudioSkill(source), NOTHING_THERE),
    lookForUpdate: (name) => show(updateStudioSkill(name).then((skill) => ({ skill: skill.changes.length ? skill : null, choices: [], more: 0 })), UP_TO_DATE),
    back: () => set(({ preview }) => preview ? { preview: null } : { choices: [] }),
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
      set((state) => ({ skills: withSkill(state.skills, skill), preview: null, choices: [], text: "", found: null }));
    },
  };
});
