let sentryPromise = null;
let posthogPromise = null;

const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;
const POSTHOG_KEY = import.meta.env.VITE_POSTHOG_KEY;


function loadSentry() {
  if (!SENTRY_DSN) {
    return Promise.resolve(null);
  }

  if (!sentryPromise) {
    sentryPromise = import("@sentry/react")
      .then((Sentry) => {
        Sentry.init({
          dsn: SENTRY_DSN,
          integrations: [Sentry.browserTracingIntegration()],
          tracesSampleRate: 0.1,
          environment: import.meta.env.MODE,
        });

        return Sentry;
      })
      .catch((error) => {
        console.error("[Telemetry] Sentry initialization failed:", error);
        sentryPromise = null;
        return null;
      });
  }

  return sentryPromise;
}


function loadPosthog() {
  if (!POSTHOG_KEY) {
    return Promise.resolve(null);
  }

  if (!posthogPromise) {
    posthogPromise = import("posthog-js")
      .then((module) => {
        const posthog = module.default;

        posthog.init(POSTHOG_KEY, {
          api_host:
            import.meta.env.VITE_POSTHOG_HOST ||
            "https://us.i.posthog.com",
          person_profiles: "identified_only",
        });

        return posthog;
      })
      .catch((error) => {
        console.error("[Telemetry] PostHog initialization failed:", error);
        posthogPromise = null;
        return null;
      });
  }

  return posthogPromise;
}


export function initializeTelemetry() {

  loadSentry();

  
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(() => {
      loadPosthog();
    }, { timeout: 4000 });
  } else {
    window.setTimeout(() => {
      loadPosthog();
    }, 1000);
  }
}



export async function identifyTelemetryUser(user) {
  if (!user?.id) return;

  const [Sentry, posthog] = await Promise.all([
    loadSentry(),
    loadPosthog(),
  ]);

  if (posthog) {
    posthog.identify(user.id, {
      email: user.email,
    });
  }

  if (Sentry) {
    Sentry.setUser({
      id: user.id,
      email: user.email,
    });
  }
}



export async function resetTelemetryUser() {
  const [Sentry, posthog] = await Promise.all([
    sentryPromise || Promise.resolve(null),
    posthogPromise || Promise.resolve(null),
  ]);

  if (posthog) {
    posthog.reset();
  }

  if (Sentry) {
    Sentry.setUser(null);
  }
}