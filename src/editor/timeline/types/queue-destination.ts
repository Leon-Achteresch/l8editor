export interface QueueDestination {
  item: number;
  path: string;
}

export interface QueueOutputSource {
  id: number;
  outputPath: string | null;
  extraOutputs?: readonly { outputPath: string | null }[];
}
