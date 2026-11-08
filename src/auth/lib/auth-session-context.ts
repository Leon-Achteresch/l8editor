import { createContext } from "react";
import type { AuthSession } from "../types/native-auth";
export const AuthSessionContext = createContext<AuthSession | null>(null);
