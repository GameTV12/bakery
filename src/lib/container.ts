/**
 * How app code reaches outside services. Each service has a real
 * implementation and a fake. The container gives the real ones by default and
 * the fakes in fakes mode (BAKERY_FAKES=1, set by the Playwright build, never
 * honoured in Vercel production). A Vitest test can override single entries.
 */

export type Env = Record<string, string | undefined>;

export function isFakesMode(env: Env = process.env): boolean {
  return env.BAKERY_FAKES === "1" && env.VERCEL_ENV !== "production";
}

export function createContainer<S extends object>(
  factories: { real: () => S; fake: () => S },
  env: Env = process.env,
) {
  let overrides: Partial<S> = {};
  let built: S | undefined;

  return {
    /** Builds the services on the first call, in the mode of that moment. */
    get(): S {
      built ??= isFakesMode(env) ? factories.fake() : factories.real();
      return { ...built, ...overrides };
    },
    /** Tests: replace single entries until `reset`. */
    override(entries: Partial<S>): void {
      overrides = { ...overrides, ...entries };
    },
    reset(): void {
      overrides = {};
    },
  };
}
