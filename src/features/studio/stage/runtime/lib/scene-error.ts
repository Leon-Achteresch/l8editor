export interface SceneError {
  message: string;
  line?: number;
}

export function describeSceneError(error: unknown): SceneError {
  return { message: error instanceof Error ? error.message : String(error) };
}
