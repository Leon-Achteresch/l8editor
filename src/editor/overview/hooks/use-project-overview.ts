import { projectNameMatcher } from "../../lib/project-name-search";
import { useProjectCompositions } from "../../project/hooks/use-project-compositions";
import { errorMessage } from "@/lib/error-message";
import { startProject } from "../../lib/start-project";
import { useMemo, useRef, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { useRecentProjects } from "./use-recent-projects";
import { recentProjectFolders } from "../lib/recent-project-folders";
import type { ProjectOverviewProps } from "../types/project-overview";

export function useProjectOverview(props: ProjectOverviewProps) {
  const { projects, storageError, forgetProject } = useRecentProjects(props.snapshot?.project.path);
  const folderLabels = useMemo(() => recentProjectFolders(projects), [projects]);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("projects");
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const locked = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const searchInput = useRef<HTMLInputElement | null>(null);
  const matches = projectNameMatcher(search);
  const compositions = useProjectCompositions(props.snapshot?.project.items);
  const disabled = props.busy || pending || !props.snapshot;
  const selectTab = (value: string) => {
    setTab(value);
    setSearch("");
  };

  const run = async (command: string, params: Record<string, unknown> = {}, close = false) => {
    if (disabled || locked.current) return;
    locked.current = true;
    setPending(true);
    setActionError(null);
    try {
      const success = await (command === "file.newProject" ? startProject(props.execute) : props.execute(command, params));
      if (success && (close || command === "file.open" || command === "file.newProject")) props.onOpenChange(false);
    } catch (cause) {
      setActionError(errorMessage(cause, "Die Aktion konnte nicht ausgeführt werden."));
    } finally {
      locked.current = false;
      setPending(false);
    }
  };

  const resumeProject = () => {
    if (disabled) return;
    if (props.snapshot?.comp) {
      props.onOpenChange(false);
      return;
    }
    const firstComposition = compositions[0];
    if (firstComposition) {
      void run("comp.open", { comp: firstComposition.id }, true);
      return;
    }
    props.onOpenChange(false);
    props.onCreate();
  };

  const fileAction = (command: string, label: string) => {
    if (disabled) return;
    if (isTauri() || (command === "file.save" && props.snapshot?.project.path)) {
      void run(command);
      return;
    }
    props.onOpenChange(false);
    props.onRequest({ key: command, command, label, keys: [], scope: "Projekt" });
  };

  return {
    search, setSearch, tab, selectTab, pending, disabled, opener, searchInput,
    error: actionError ?? props.engineError,
    storageError,
    compositions,
    filteredCompositions: matches ? compositions.filter((item) => matches(item.name)) : compositions,
    folderLabels,
    filteredProjects: matches ? projects.filter((project) => matches(project.path)) : projects,
    run, fileAction, resumeProject,
    removeRecent: (path: string) => { if (forgetProject(path)) searchInput.current?.focus(); },
  };
}
