/** Keep technical diagnostics useful without sending credentials or local file names. */
export function redactTelemetryText(value: string): string {
  return value
    .replace(/\b(Bearer\s+)\S+/gi, '$1[redacted]')
    .replace(/\b(token|password|secret|authorization|cookie|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(?:\/Users\/|\/home\/|[A-Z]:\\Users\\)[^\s"'<>]+/gi, '[local-path]')
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]+/gi, '$1');
}

export function sanitizeTelemetry(value: unknown): unknown {
  if (typeof value === 'string') return redactTelemetryText(value);
  if (Array.isArray(value)) return value.map(sanitizeTelemetry);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key,
      /password|secret|authorization|cookie|token|email|\$initial_person_info/i.test(key)
        ? '[redacted]' : sanitizeTelemetry(item),
    ]));
  }
  return value;
}
