import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PostHogConfig } from 'posthog-js';

const sdk = vi.hoisted(() => ({ init: vi.fn(), capture: vi.fn(), captureException: vi.fn(), identify: vi.fn(), reset: vi.fn() }));
vi.mock('posthog-js', () => ({ default: sdk }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('MODE', 'development');
  vi.stubEnv('VITE_POSTHOG_PROJECT_TOKEN', 'phc_test');
});

describe('telemetry delivery', () => {
  it('does not transmit anything without a configured project', async () => {
    vi.stubEnv('VITE_POSTHOG_PROJECT_TOKEN', '');
    const telemetry = await import('./telemetry');
    telemetry.initializeTelemetry();
    telemetry.trackEvent('editor_command_completed');
    telemetry.reportError(new Error('failure'), 'test');
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.capture).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it('captures errors and identity while masking replay and diagnostic secrets', async () => {
    const telemetry = await import('./telemetry');
    telemetry.initializeTelemetry();
    telemetry.initializeTelemetry();
    expect(sdk.init).toHaveBeenCalledTimes(1);
    const config: Partial<PostHogConfig> = sdk.init.mock.calls[0][1];
    expect(config.session_recording).toMatchObject({ maskAllInputs: true, maskTextSelector: '*' });
    expect(config.capture_exceptions).toMatchObject({ capture_unhandled_errors: true, capture_unhandled_rejections: true });
    const error = new Error('render failed');
    telemetry.reportError(error, 'editor_command', { command: 'renderQueue.render' });
    expect(sdk.captureException).toHaveBeenCalledWith(error, { source: 'editor_command', command: 'renderQueue.render' });
    telemetry.identifyTelemetryUser('user_123');
    telemetry.identifyTelemetryUser(null);
    expect(sdk.identify).toHaveBeenCalledWith('user_123');
    expect(sdk.reset).toHaveBeenCalledOnce();
    if (typeof config.before_send !== 'function') throw new Error('Missing privacy filter');
    const event = config.before_send({ event: '$exception', uuid: 'test', properties: { token: 'secret-value', message: 'file /Users/leon/private.mov failed for test@example.com', $current_url: 'https://app.example/?token=secret' } });
    expect(event?.properties.token).toBe('phc_test');
    expect(JSON.stringify(event)).not.toContain('secret-value');
    expect(JSON.stringify(event)).not.toContain('private.mov');
    expect(JSON.stringify(event)).not.toContain('test@example.com');
    expect(JSON.stringify(event)).not.toContain('?token');
  });
});
