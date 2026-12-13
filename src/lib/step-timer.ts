// Records how long each named step of a request takes, in whole
// milliseconds. Used by /api/unlock so a slow door unlock can be broken
// down step by step (pod_access_events.timings_ms, podHq 0117) instead of
// guessed. Same helper as podHq src/lib/step-timer.ts.
// A step timed twice adds up; a step that throws is still recorded.

export interface StepTimer {
  time<T>(step: string, fn: () => Promise<T>): Promise<T>;
  readonly timings: Record<string, number>;
}

export function createStepTimer(now: () => number = () => performance.now()): StepTimer {
  const timings: Record<string, number> = {};
  return {
    timings,
    async time<T>(step: string, fn: () => Promise<T>): Promise<T> {
      const startedAt = now();
      try {
        return await fn();
      } finally {
        timings[step] = (timings[step] ?? 0) + Math.round(now() - startedAt);
      }
    },
  };
}
