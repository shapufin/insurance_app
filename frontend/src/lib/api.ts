import type { components } from "../types/api";
import { activeMessages } from "./locale";

export type UserOut = components["schemas"]["UserOut"];

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const CSRF_COOKIE = "csrftoken";
const CSRF_HEADER = "X-CSRFToken";

function readCookie(name: string): string | null {
  const match = document.cookie.split("; ").find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

// Session auth lives in an HttpOnly-equivalent server cookie. The browser never holds a token
// in JavaScript (HANDOVER 14.5); this CSRF value is only echoed back in a header.
export async function ensureCsrf(): Promise<void> {
  if (readCookie(CSRF_COOKIE) === null) {
    await fetch("/api/auth/csrf", { credentials: "same-origin" });
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
  } catch {
    // Non-JSON error bodies fall through to the generic message.
  }
  return activeMessages().errors.generic;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body !== undefined) headers.set("Content-Type", "application/json");
  if (method !== "GET" && method !== "HEAD") {
    await ensureCsrf();
    const token = readCookie(CSRF_COOKIE);
    if (token) headers.set(CSRF_HEADER, token);
  }
  const response = await fetch(path, { ...init, method, headers, credentials: "same-origin" });
  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response));
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function apiFormData<T>(path: string, body: FormData): Promise<T> {
  await ensureCsrf();
  const headers = new Headers({ Accept: "application/json" });
  const token = readCookie(CSRF_COOKIE);
  if (token) headers.set(CSRF_HEADER, token);
  const response = await fetch(path, {
    method: "POST",
    body,
    headers,
    credentials: "same-origin",
  });
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response));
  return (await response.json()) as T;
}
