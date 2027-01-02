import { useState, useEffect, lazy, Suspense } from "react";

import { AuthStorage, authFetch } from "./auth/authService";
import { startCheckout } from "./components/plans";
import TrialGate from "./components/TrialGate";
import PasswordReset from "./auth/PasswordReset";
import { oauthReturn } from "./auth/oauthReturn";
import { resetToken } from "./auth/resetToken";

// ── Lazy-loaded application sections ─────────────────────────────────────────

// Authentication
const Auth = lazy(() => import("./auth/Auth"));

// Subscription
const PlanSelect = lazy(() => import("./auth/PlanSelect"));

// Public pages
const LandingPage = lazy(() => import("./marketing/LandingPage"));
const SharedView = lazy(() => import("./pages/SharedView"));

// Application
const App = lazy(() => import("./App"));

// Onboarding
const Onboarding = lazy(() => import("./onboarding/Onboarding"));

// Quick capture
const CapturePage = lazy(() => import("./views/CapturePage"));

// Team invites
const JoinTeam = lazy(() => import("./pages/JoinTeam"));

// Blind testers: no account
const Tester = lazy(() => import("./pages/Tester"));

// ── Loading fallback ─────────────────────────────────────────────────────────

function LoadingFallback() {
  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: "#0f0e0b",
        color: "#c8a96e",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "var(--font-sans)",
        fontSize: 16,
        fontStyle: "italic",
      }}
    >
      Thought Biography is loading...
    </div>
  );
}

// ── The complete routing logic for Thought Biography ─────────────────────────
//
//  Route:
//    /           → LandingPage   (not logged in)
//    /app        → App shell     (logged in + onboarding done)
//    /onboarding → Onboarding    (logged in + first session)
//
//  State machine:
//    "landing"     — visitor hasn't authenticated
//    "auth"        — visitor clicked CTA, showing login/register
//    "shared"      — opened a share link (?share_token=): public read-only viewer
//    "plan"        — just registered: start the 14-day Stripe trial or skip
//    "confirming"  — back from Stripe Checkout, activating the subscription
//    "onboarding"  — just registered, first-time experience
//    "app"         — authenticated + onboarded
//
// ─────────────────────────────────────────────────────────────────────────────

// /capture — fast-entry page when launched from home screen icon
// Must be checked before any auth/scene logic so it works immediately on tap.
function isCaptureRoute() {
  return window.location.pathname === "/capture";
}

function isJoinTeamRoute() {
  return window.location.pathname === "/join-team";
}

function returnedSessionId() {
  const p = new URLSearchParams(window.location.search);
  return p.get("subscribed") === "true" ? p.get("session_id") : null;
}

function shareTokenFromUrl() {
  return new URLSearchParams(window.location.search).get("share_token");
}

function nextScene() {
  return localStorage.getItem("tb_onboarded") ? "app" : "onboarding";
}

// ── Root component ────────────────────────────────────────────────────────────

function Scenes() {
  const [scene, setScene] = useState(() => {
    if (oauthReturn) return "auth";
    // /capture — launched from home screen icon.
    // If logged in, show capture page.
    // If not logged in, fall through to auth then return to capture.
    if (isCaptureRoute()) {
      if (AuthStorage.isLoggedIn()) return "capture";

      sessionStorage.setItem("tb_post_auth_route", "/capture");
      return "auth";
    }

    // A share link is a public page.
    // Therapists/coaches never see the marketing site or a login.
    if (shareTokenFromUrl()) return "shared";

    // Team invite: keep the token so it survives registration or sign-in.
    if (isJoinTeamRoute()) {
      const p = new URLSearchParams(window.location.search);
      if (p.get("token")) {
        sessionStorage.setItem("tb_join_token", p.get("token"));
        sessionStorage.setItem("tb_join_workspace", p.get("workspace_id") || "");
      }
      return AuthStorage.isLoggedIn() ? "join" : "auth";
    }

    // Determine initial scene from stored state.
    if (AuthStorage.isLoggedIn()) {
      // Returning from Stripe Checkout — activate the plan before showing anything.
      if (returnedSessionId()) return "confirming";

      const onboarded = localStorage.getItem("tb_onboarded");

      return onboarded ? "app" : "onboarding";
    }

    return "landing";
  });

  const [authMode, setAuthMode] = useState("register");
  const [user, setUser] = useState(AuthStorage.getUser());

  const [pendingPlan, setPendingPlan] = useState(null);

  // ── Stripe session confirmation ────────────────────────────────────────────
  //
  // Stripe redirects back with ?session_id.
  // Confirm server-side so access never depends on webhook timing.
  //
  // The query string is left in place so <App /> can still show its
  // "trial started" banner.

  useEffect(() => {
    if (scene !== "confirming") return;

    const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

    authFetch(`${API}/subscription/confirm`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        session_id: returnedSessionId(),
      }),
    })
      .catch(() => {
        // The webhook may already have activated the plan.
      })
      .finally(() => {
        setScene(nextScene());
      });
  }, [scene]);

  // ── Navigation handlers ────────────────────────────────────────────────────

  function handleGetStarted(plan) {
    // A pricing card remembers the chosen plan.
    // We can jump to checkout after signup.
    if (plan) {
      setPendingPlan(plan);
    }

    setAuthMode("register");
    setScene("auth");
  }

  function handleSignIn() {
    // Nav "sign in" — go to login mode.
    setAuthMode("login");
    setScene("auth");
  }

  // ── Authentication ────────────────────────────────────────────────────────

  function handleAuthenticated(u, mode) {
    setUser(u);

    // If launched from /capture and not logged in,
    // return to capture after authentication.
    const postAuthRoute = sessionStorage.getItem("tb_post_auth_route");

    if (postAuthRoute === "/capture" && mode === "login") {
      sessionStorage.removeItem("tb_post_auth_route");
      setScene("capture");
      return;
    }

    // Invited members join first and skip plan selection.
    if (sessionStorage.getItem("tb_join_token")) {
      setPendingPlan(null);
      setScene("join");
      return;
    }

    // If the user selected a plan before registration,
    // start Stripe Checkout.
    if (pendingPlan) {
      const plan = pendingPlan;

      setPendingPlan(null);

      startCheckout(plan).catch(() => {
        setScene(mode === "register" ? "plan" : nextScene());
      });

      return;
    }

    // New registration → plan selection.
    if (mode === "register") {
      setScene("plan");
      return;
    }

    // Existing user → next appropriate scene.
    setScene(nextScene());
  }

  // ── Plan selection ─────────────────────────────────────────────────────────

  function handlePlanSkip() {
    // No trial started: straight into the read-only app.
    // Onboarding writes an entry, which requires a subscription.
    // Therefore onboarding is skipped.
    localStorage.setItem("tb_onboarded", "1");
    setScene("app");
  }

  // ── Onboarding ─────────────────────────────────────────────────────────────

  function handleOnboardingComplete() {
    localStorage.setItem("tb_onboarded", "1");
    setScene("app");
  }

  // ── Logout ─────────────────────────────────────────────────────────────────

  function handleLogout() {
    AuthStorage.clear();

    localStorage.removeItem("tb_onboarded");

    setUser(null);
    setScene("landing");
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  let content;

  if (scene === "capture") {
    content = (
      <CapturePage
        onOpenApp={() => {
          window.history.pushState({}, "", "/");
          setScene(nextScene());
        }}
      />
    );

  } else if (scene === "join") {
    content = (
      <JoinTeam
        onDone={() => {
          window.history.replaceState({}, "", "/");
          localStorage.setItem("tb_onboarded", "1");
          setScene("app");
        }}
      />
    );

  } else if (scene === "shared") {
    content = (
      <SharedView shareToken={shareTokenFromUrl()} />
    );

  } else if (scene === "landing") {
    content = (
      <LandingPage
        onGetStarted={handleGetStarted}
        onSignIn={handleSignIn}
      />
    );

  } else if (scene === "auth") {
    content = (
      <Auth
        onAuthenticated={handleAuthenticated}
        initialMode={authMode}
      />
    );

  } else if (scene === "plan") {
    content = (
      <PlanSelect onSkip={handlePlanSkip} />
    );

  } else if (scene === "confirming") {
    content = (
      <div
        style={{
          minHeight: "100dvh",
          background: "#0f0d0a",
          color: "rgba(200,169,110,0.7)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-sans)",
          fontSize: 16,
          fontStyle: "italic",
        }}
      >
        Activating your trial…
      </div>
    );

  } else if (scene === "onboarding") {
    content = (
      <Onboarding
        user={user}
        onComplete={handleOnboardingComplete}
      />
    );

  } else {
    content = (
      <App
        user={user}
        onLogout={handleLogout}
      />
    );
  }

  // ── Final render ────────────────────────────────────────────────────────────
  //
  // Suspense handles lazy-loaded components.
  // TrialGate remains mounted for every scene.
  //
  // Any 402 from the API (a write or AI call without a subscription)
  // can therefore open the "start your free trial" prompt.

  return (
    <>
      <Suspense fallback={<LoadingFallback />}>
        {content}
      </Suspense>

      <TrialGate />
    </>
  );
}
export default function Root() {
  const [token, setToken] = useState(resetToken);
  if (window.location.pathname === "/tester") {
    return <Suspense fallback={<LoadingFallback />}><Tester /></Suspense>;
  }
  return token ? <PasswordReset token={token} onBack={() => setToken(null)} /> : <Scenes />;
}
