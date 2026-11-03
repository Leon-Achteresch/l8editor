import { createContext } from "react";
import type { RegisterNativeShellSession } from "../types/native-shell";

export const NativeShellContext = createContext<RegisterNativeShellSession | null>(null);
