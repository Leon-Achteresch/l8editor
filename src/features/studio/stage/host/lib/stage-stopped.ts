export class StageStopped extends Error {
  constructor() {
    super("stopped");
    this.name = "StageStopped";
  }
}
