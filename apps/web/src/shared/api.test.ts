import { afterEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth/store";

import { api, ApiError } from "./api";

describe("API response errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("preserves the status of a non-JSON gateway error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<h1>Bad Gateway</h1>", {
      status: 502,
      headers: { "Content-Type": "text/html" },
    })));

    const error = await api.auth.guest().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, message: "HTTP 502" });
  });

  it("rejects malformed JSON on a successful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{invalid", { status: 200 })));

    await expect(api.auth.guest()).rejects.toMatchObject({
      status: 200,
      message: "Invalid API response",
    });
  });
});

describe("authenticated refresh", () => {
  const user = { id: "fixture", email: "fixture@example.com", displayName: "Fixture", createdAt: "" };
  const tokens = { accessToken: "synthetic-access", refreshToken: "synthetic-refresh", accessExpiresAt: "", refreshExpiresAt: "" };

  afterEach(() => {
    useAuthStore.setState({ user: null, tokens: null });
    vi.unstubAllGlobals();
  });

  it.each(["server", "network", "malformed"])("preserves the session after a %s refresh failure", async (reason) => {
    useAuthStore.setState({ user, tokens });
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }));
    if (reason === "network") fetch.mockRejectedValueOnce(new Error("offline"));
    else fetch.mockResolvedValueOnce(new Response("invalid", { status: reason === "server" ? 502 : 200 }));
    vi.stubGlobal("fetch", fetch);
    await expect(api.auth.me()).rejects.toMatchObject({ status: 503 });
    expect(useAuthStore.getState()).toMatchObject({ user, tokens });
  });

  it("clears the session after the refresh token is rejected", async () => {
    useAuthStore.setState({ user, tokens });
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 })));
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
    expect(useAuthStore.getState()).toMatchObject({ user: null, tokens: null });
  });

  it("retries with the new access token after a successful refresh", async () => {
    useAuthStore.setState({ user, tokens });
    const next = { ...tokens, accessToken: "synthetic-new-access", refreshToken: "synthetic-new-refresh" };
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json(next))
      .mockResolvedValueOnce(Response.json(user));
    vi.stubGlobal("fetch", fetch);
    await expect(api.auth.me()).resolves.toEqual(user);
    expect(fetch.mock.calls[2]?.[1].headers.get("Authorization")).toBe("Bearer synthetic-new-access");
    expect(useAuthStore.getState().tokens).toEqual(next);
  });

  it("ignores a refresh rejection after a new session with the same access token starts", async () => {
    useAuthStore.setState({ user, tokens });
    let rejectOld!: (response: Response) => void;
    const oldReply = new Promise<Response>((resolve) => { rejectOld = resolve; });
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockReturnValueOnce(oldReply);
    vi.stubGlobal("fetch", fetch);
    const request = api.auth.me().catch((error) => error);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const next = { ...tokens, refreshToken: "synthetic-new-refresh" };
    useAuthStore.setState({ user, tokens: next });
    rejectOld(new Response(null, { status: 401 }));
    expect(await request).toMatchObject({ status: 401 });
    expect(useAuthStore.getState()).toMatchObject({ user, tokens: next });
  });
});
