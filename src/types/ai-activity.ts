export type AiActivityOwner = "chat" | "studio";

export interface AiActivityState {
  owner: AiActivityOwner | null;
  begin: (owner: AiActivityOwner) => boolean;
  end: (owner: AiActivityOwner) => void;
}
