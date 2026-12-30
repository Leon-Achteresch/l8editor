import { create } from "zustand";
import type { StudioFrameState } from "../types/studio-frame";

export const useStudioFrameStore = create<StudioFrameState>()(() => ({ toolbar: null, footer: null }));

export const setStudioToolbar = (toolbar: HTMLDivElement | null) => { useStudioFrameStore.setState({ toolbar }); };

export const setStudioFooter = (footer: HTMLDivElement | null) => { useStudioFrameStore.setState({ footer }); };
