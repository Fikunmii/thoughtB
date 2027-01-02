import { authFetch } from "../../auth/authService";

const API = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** JSON call to a fidelity endpoint. Throws an Error with the server's message. */
export async function request(path, method = "GET", body) {
  const res = await authFetch(`${API}${path}`, {
    method,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(typeof data.detail === "string" ? data.detail : "Something went wrong. Try again.");
    error.status = res.status;
    throw error;
  }
  return data;
}

export const TOUCH = "max-md:min-h-11";
