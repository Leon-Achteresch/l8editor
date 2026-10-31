import { createContext } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { ProjectMenuAction } from "../types/project-menu";

export const ProjectMenuContext = createContext<ProjectMenuAction[]>([]);
export const ProjectMenuRegistrationContext = createContext<Dispatch<SetStateAction<ProjectMenuAction[]>> | null>(null);
