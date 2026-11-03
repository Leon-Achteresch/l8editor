export interface QueuedCommand {
  command: string;
  params: Record<string, unknown>;
  listeners: { resolve: (success: boolean) => void; reject: (cause: unknown) => void }[];
}
