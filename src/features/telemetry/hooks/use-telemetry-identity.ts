import { useEffect } from 'react';
import { identifyTelemetryUser } from '../lib/telemetry';

export function useTelemetryIdentity(userId: string | null | undefined) {
  useEffect(() => {
    identifyTelemetryUser(userId);
    return () => identifyTelemetryUser(null);
  }, [userId]);
}
