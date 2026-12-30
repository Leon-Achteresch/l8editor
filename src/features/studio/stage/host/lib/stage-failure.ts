export class StageFailure extends Error {
  readonly line: number | undefined;

  constructor(message: string, line?: number) {
    super(message);
    this.name = "StageFailure";
    this.line = line;
  }
}

export class StageStopped extends Error {
  constructor() {
    super("stopped");
    this.name = "StageStopped";
  }
}
