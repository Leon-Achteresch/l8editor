import { createContext } from "react";
import { createLiveValue } from "../playback/lib/live-value";

export const EditorActivityContext = createContext(createLiveValue(false));
