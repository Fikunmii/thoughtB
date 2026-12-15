import {
  identifyTelemetryUser,
  resetTelemetryUser,
} from "../telemetry";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const AuthStorage = {
  save: (tokens, user) => {
    sessionStorage.setItem("tb_access", tokens.access_token);
    localStorage.setItem("tb_refresh", tokens.refresh_token);
    localStorage.setItem("tb_user", JSON.stringify(user));

    if (user?.id) {
      identifyTelemetryUser(user).catch((error) => {
        console.error("[Auth] User identification failed:", error);
      });
    }
  },

  getAccess: () => sessionStorage.getItem("tb_access"),

  getRefresh: () => localStorage.getItem("tb_refresh"),

  getUser: () => {
    try {
      return JSON.parse(localStorage.getItem("tb_user"));
    } catch {
      return null;
    }
  },

  clear: () => {
    sessionStorage.removeItem("tb_access");
    localStorage.removeItem("tb_refresh");
    localStorage.removeItem("tb_user");

    resetTelemetryUser().catch((error) => {
      console.error("[Auth] Telemetry reset failed:", error);
    });
  },

  isLoggedIn: () => !!sessionStorage.getItem("tb_access"),
};

function notifyPaywall(res) {
  if (res.status === 402) {
    res.clone()
      .json()
      .then((data) => {
        const detail = data?.detail;

        if (
          detail &&
          typeof detail === "object" &&
          [
            "subscription_required",
            "payment_failed",
            "upgrade_required",
          ].includes(detail.reason)
        ) {
          window.dispatchEvent(
            new CustomEvent("tb:paywall", { detail })
          );
        }
      })
      .catch(() => {});
  }

  return res;
}

export async function authFetch(url, options = {}) {
  const token = AuthStorage.getAccess();

  const contentType =
    options.body &&
    !(options.body instanceof FormData) &&
    !options.headers?.["Content-Type"]
      ? { "Content-Type": "application/json" }
      : {};

  const res = await fetch(url, {
    ...options,
    headers: {
      ...contentType,
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    const refreshToken = AuthStorage.getRefresh();

    if (!refreshToken) {
      AuthStorage.clear();
      window.location.reload();
      return res;
    }

    const refreshRes = await fetch(`${API}/auth/refresh`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        refresh_token: refreshToken,
      }),
    });

    if (!refreshRes.ok) {
      AuthStorage.clear();
      window.location.reload();
      return res;
    }

    const data = await refreshRes.json();

    AuthStorage.save(
      {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      },
      data.user
    );

    return notifyPaywall(
      await fetch(url, {
        ...options,
        headers: {
          ...contentType,
          ...options.headers,
          Authorization: `Bearer ${data.access_token}`,
        },
      })
    );
  }

  return notifyPaywall(res);
}