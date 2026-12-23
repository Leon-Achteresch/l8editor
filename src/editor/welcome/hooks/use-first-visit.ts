import { useState } from "react";
import { parseRecentProjects, RECENT_PROJECTS_KEY } from "../../overview/lib/recent-projects";

const STORAGE_KEY = "l8editor:first-steps";

function isFirstVisit() {
  try {
    return localStorage.getItem(STORAGE_KEY) === null && parseRecentProjects(localStorage.getItem(RECENT_PROJECTS_KEY)).length === 0;
  } catch { return false; }
}

export function useFirstVisit() {
  const [invited, setInvited] = useState(isFirstVisit);
  function dismiss() {
    setInvited(false);
    try { localStorage.setItem(STORAGE_KEY, "seen"); } catch { return; }
  }
  return { invited, dismiss };
}
