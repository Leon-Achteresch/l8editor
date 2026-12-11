import type { AiProfile, AiProfileId } from "./ai-profile";

export interface AiProfileSelectProps {
  profiles: AiProfile[];
  value: AiProfileId;
  disabled: boolean;
  onChange: (profile: AiProfileId) => void;
}
