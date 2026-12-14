import { ApiError } from "./ApiError";
import { useAuthStore } from "@/features/auth/store";
import type {
  AuthResponse,
  CatalogProduct,
  EditOp,
  Project,
  RankedProduct,
  RecomposeResponse,
  Scene,
  StyleProfile,
  Survey,
  SurveyAnswer,
  TokenPair,
  User,
} from "@/shared/types";

const BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";



/**
 * In-flight refresh promise, so a burst of 401s only triggers one /auth/refresh
 * round-trip. All callers await the same promise and then retry with the new
 * access token.
 */
let refreshInFlight: { token: string; promise: Promise<TokenPair | null> } | null = null;

async function refreshTokens(): Promise<TokenPair | null> {
  const refreshToken = useAuthStore.getState().tokens?.refreshToken;
  if (!refreshToken) return null;
  if (refreshInFlight?.token === refreshToken) return refreshInFlight.promise;

  const current = () => useAuthStore.getState().tokens?.refreshToken === refreshToken;
  const pending = { token: refreshToken, promise: (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          if (current()) useAuthStore.getState().clear();
          return null;
        }
        throw new Error("Temporary refresh failure");
      }
      const tokens: TokenPair = await res.json();
      if (!tokens?.accessToken || !tokens.refreshToken) throw new Error("Invalid refresh response");
      if (!current()) return null;
      useAuthStore.getState().setTokens(tokens);
      return tokens;
    } catch {
      throw new ApiError(503, "Session refresh is temporarily unavailable. Try again.");
    }
  })() };
  refreshInFlight = pending;
  try {
    return await pending.promise;
  } finally {
    if (refreshInFlight === pending) refreshInFlight = null;
  }
}

async function rawFetch(
  path: string,
  init: RequestInit,
  authToken: string | undefined,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
  return fetch(`${BASE}${path}`, { ...init, headers });
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  { auth = true, read }: { auth?: boolean; read?: (response: Response) => Promise<T> } = {},
): Promise<T> {
  const session = useAuthStore.getState();
  let credentials = auth ? session.tokens : null;
  let res = await rawFetch(path, init, credentials?.accessToken);

  // If we get a 401 on an authed request, try one silent refresh + retry.
  if (auth && res.status === 401 && useAuthStore.getState().tokens?.refreshToken &&
      useAuthStore.getState().user?.id === session.user?.id) {
    const active = useAuthStore.getState().tokens;
    const fresh = active?.refreshToken !== credentials?.refreshToken ? active : await refreshTokens();
    if (fresh) {
      credentials = fresh;
      res = await rawFetch(path, init, credentials.accessToken);
    }
  }

  if (res.ok && read) return read(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: unknown;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      if (res.ok) throw new ApiError(res.status, "Invalid API response");
    }
  }
  if (!res.ok) {
    // If still 401 after refresh, the session is dead. Clear it.
    if (auth && res.status === 401 && credentials &&
        useAuthStore.getState().tokens?.refreshToken === credentials.refreshToken) {
      useAuthStore.getState().clear();
    }
    const detail =
      body && typeof body === "object" && "detail" in body
        ? (body as { detail: unknown }).detail
        : body;
    throw new ApiError(res.status, detail);
  }
  return body as T;
}

export const api = {
  auth: {
    register: (email: string, password: string, displayName: string) =>
      request<AuthResponse>(
        "/auth/register",
        { method: "POST", body: JSON.stringify({ email, password, displayName }) },
        { auth: false },
      ),
    login: (email: string, password: string) =>
      request<AuthResponse>(
        "/auth/login",
        { method: "POST", body: JSON.stringify({ email, password }) },
        { auth: false },
      ),
    guest: () =>
      request<AuthResponse>("/auth/guest", { method: "POST" }, { auth: false }),
    refresh: (refreshToken: string) =>
      request<TokenPair>(
        "/auth/refresh",
        { method: "POST", body: JSON.stringify({ refreshToken }) },
        { auth: false },
      ),
    logout: (refreshToken: string) =>
      request<void>(
        "/auth/logout",
        { method: "POST", body: JSON.stringify({ refreshToken }) },
        { auth: false },
      ),
    me: () => request<User>("/auth/me"),
  },
  projects: {
    list: () => request<{ items: Project[] }>("/projects"),
    create: (input: {
      name: string;
      roomWidthM: number;
      roomDepthM: number;
      roomHeightM: number;
    }) =>
      request<Project>("/projects", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    get: (id: string) => request<Project>(`/projects/${id}`),
    updateScene: (id: string, expectedVersion: number, scene: Scene) =>
      request<Project>(`/projects/${id}/scene`, {
        method: "PUT",
        body: JSON.stringify({ expectedVersion, scene }),
      }),
    remove: (id: string) =>
      request<void>(`/projects/${id}`, { method: "DELETE" }),
    applyEdits: (id: string, expectedVersion: number, ops: EditOp[]) =>
      request<Project>(`/projects/${id}/scene/edits`, {
        method: "POST",
        body: JSON.stringify({ expectedVersion, ops }),
      }),
    recompose: (
      id: string,
      expectedVersion: number,
      args: { style?: string; profileId?: string | null; preserveLocked?: boolean },
    ) =>
      request<RecomposeResponse>(`/projects/${id}/scene/recompose`, {
        method: "POST",
        body: JSON.stringify({
          expectedVersion,
          style: args.style ?? "cozy",
          profileId: args.profileId ?? null,
          preserveLocked: args.preserveLocked ?? true,
        }),
      }),
  },
  catalog: {
    list: () => request<{ items: CatalogProduct[] }>("/catalog/products"),
    recommend: (args: { style?: string; profileId?: string | null; limit?: number }) => {
      const params = new URLSearchParams();
      if (args.profileId) params.set("profileId", args.profileId);
      else params.set("style", args.style ?? "cozy");
      params.set("limit", String(args.limit ?? 20));
      return request<{ items: RankedProduct[] }>(`/catalog/recommend?${params}`);
    },
  },
  styleProfiles: {
    getSurvey: () => request<Survey>("/style-profiles/survey", {}, { auth: false }),
    create: (answers: SurveyAnswer[]) =>
      request<StyleProfile>("/style-profiles", {
        method: "POST",
        body: JSON.stringify({ answers }),
      }),
    latest: (signal: AbortSignal) => request<StyleProfile>("/style-profiles/me/latest", { signal }),
  },
  upload: {
    availability: (signal: AbortSignal) =>
      request<{ status: "available" | "disabled" | "guest" }>("/transform-room/availability", { signal }),
    transformRoom: async (body: {
      roomType: string;
      style: string;
      colorPalette: string;
      budget: string;
      interests: string[];
    }): Promise<{ success: boolean; imageUrl: string }> => {
      const res = await request<{ success: boolean; image_url: string }>(
        "/transform-room",
        {
          method: "POST",
          body: JSON.stringify({
            room_type: body.roomType,
            style: body.style,
            color_palette: body.colorPalette,
            budget: body.budget,
            interests: body.interests,
          }),
        },
      );
      return { success: res.success, imageUrl: res.image_url };
    },
    getGeneratedImage: (path: string, signal: AbortSignal) =>
      request(path, { signal }, { read: (response) => response.blob() }),
  },
};

export { ApiError };
