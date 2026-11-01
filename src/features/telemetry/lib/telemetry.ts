import posthog from 'posthog-js';
import type { Properties } from 'posthog-js';
import { sanitizeTelemetry } from './privacy';

let initialized = false;

export function initializeTelemetry() {
  const token = import.meta.env.VITE_POSTHOG_PROJECT_TOKEN;
  if (initialized || !token || import.meta.env.MODE === 'test') return;
  posthog.init(token, {
    api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://eu.i.posthog.com',
    defaults: '2026-08-30',
    capture_pageview: { path: true, hash: true },
    disable_capture_url_hashes: false,
    capture_pageleave: true,
    capture_exceptions: { capture_unhandled_errors: true, capture_unhandled_rejections: true, capture_console_errors: false },
    autocapture: { capture_copied_text: false },
    mask_all_text: true,
    mask_all_element_attributes: true,
    enable_recording_console_log: false,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
      blockSelector: 'canvas, video, img, [data-private], .cl-rootBox',
      recordCrossOriginIframes: false,
    },
    before_send: (event) => {
      if (!event) return null;
      event.properties.route = window.location.hash.split("?")[0].replace(/^#/, "") || "/";
      // Replay snapshots are already masked by rrweb; traversing them would break its encoding.
      if (event.event !== '$snapshot') {
        const properties = sanitizeTelemetry(event.properties);
        if (properties && typeof properties === 'object' && !Array.isArray(properties)) {
          event.properties = { ...properties, token };
        }
      }
      return event;
    },
    loaded: (client) => client.register({ app: 'l8editor', environment: import.meta.env.MODE, app_version: __APP_VERSION__ }),
  });
  initialized = true;
  trackEvent('app_started');
}

export function trackEvent(event: string, properties: Properties = {}) {
  if (initialized) posthog.capture(event, properties);
}

export function reportError(error: unknown, source: string, properties: Properties = {}) {
  if (!initialized) return;
  posthog.captureException(error instanceof Error ? error : new Error(String(error)), { source, ...properties });
}

export function identifyTelemetryUser(userId: string | null | undefined) {
  if (!initialized) return;
  if (userId) posthog.identify(userId);
  else posthog.reset();
}
