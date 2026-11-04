export class ProjectBusyError extends Error {
  constructor() {
    super("Die Engine ist noch beschäftigt.");
    this.name = "ProjectBusyError";
  }
}
