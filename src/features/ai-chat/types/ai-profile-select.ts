import type { AiProfile, AiProfileId } from "./ai-profile";

export interface AiProfileSelectProps {
  profiles: AiProfile[];
  value: AiProfileId | null;
  disabled: boolean;
  onChange: (profile: AiProfileId) => void;
}
