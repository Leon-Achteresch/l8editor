export function describeError(error: unknown): string {
  if (error instanceof Error) return error.stack || `${error.name}: ${error.message}`;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error, null, 2) ?? 'Unknown error';
  } catch {
    return 'Unknown error (details could not be serialized)';
  }
}

export function createErrorReport(error: unknown, componentStack?: string): string {
  return [
    'l8editor · Fehlerbericht',
    `Zeit: ${new Date().toISOString()}`,
    `Umgebung: ${navigator.userAgent}`,
    '',
    describeError(error),
    componentStack ? `\nReact-Komponenten:${componentStack}` : '',
  ].filter(Boolean).join('\n');
}
