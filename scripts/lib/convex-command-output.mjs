export function parseConvexCommandOutput(output) {
  // Mutations returning void succeed with no stdout; queries still return JSON.
  return output.trim() ? JSON.parse(output) : null;
}
