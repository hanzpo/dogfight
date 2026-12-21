import { afterEach, describe, expect, it, vi } from "vitest";
import { createApi } from "../server/api";
import { AUTH_ORIGIN } from "../server/hanzpo-auth";
import { SqliteStore } from "../server/store";

const origin = "https://dogfight.hanzpo.com";

afterEach(() => vi.unstubAllGlobals());

describe("Dogfight accounts", () => {
  it("isolates guest sessions, rejects cross-origin writes and invalidates a signed-out guest", async () => {
    const store = new SqliteStore(":memory:");
    const api = createApi(store, true);
    const response = await api.request(origin + "/api/auth/guest", { method: "POST" });
    const session = response.headers.get("set-cookie")!;
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/Secure/i);
    const headers = { cookie: session.split(";")[0]! };
    const me = async () => (await (await api.request(origin + "/api/me", { headers })).json()).account;
    expect((await me()).anonymous).toBe(true);
    const logout = origin + "/api/signout";
    expect((await api.request(logout, { method: "POST", headers: { ...headers, origin: "https://other.test" } })).status).toBe(403);
    expect(await me()).toBeTruthy();
    await api.request(logout, { method: "POST", headers });
    expect(await me()).toBeNull();
    store.close();
  });

  it("accepts only signed, unexpired app tokens and promotes the current guest once", async () => {
    const store = new SqliteStore(":memory:");
    const api = createApi(store, true);
    const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
    vi.stubGlobal("fetch", async (url: string) => {
      expect(url).toBe(AUTH_ORIGIN + "/.well-known/jwks.json");
      return Response.json({ keys: [{ ...jwk, kid: "test" }] });
    });
    const token = async (aud = "dogfight.hanzpo.com", exp = Date.now() / 1000 + 120) => {
      const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const claims = { iss: AUTH_ORIGIN, aud, exp, sub: "subject", name: "Ana", email: "ana@example.test" };
      const input = encode({ alg: "ES256", kid: "test" }) + "." + encode(claims);
      const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, Buffer.from(input));
      return input + "." + Buffer.from(signature).toString("base64url");
    };
    const callback = (value: string, back = origin + "/lab") => api.request(origin + "/.auth/callback", {
      method: "POST", headers: { origin: AUTH_ORIGIN }, body: new URLSearchParams({ token: value, return: back }),
    });
    expect((await callback(await token("another.hanzpo.com"))).status).toBe(400);
    expect((await callback(await token(undefined, 0))).status).toBe(400);
    const signed = await token();
    expect((await callback(signed + "bad")).status).toBe(400);
    expect((await callback(signed, "https://outside.test")).headers.get("location")).toBe("/");
    const login = await callback(signed);
    expect(login.headers.get("location")).toBe(origin + "/lab");
    const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
    const guest = await api.request(origin + "/api/auth/guest", { method: "POST" });
    const guestCookie = guest.headers.get("set-cookie")!.split(";")[0]!;
    const { account } = await guest.json();
    const me = async (cookie: string) => (await (await api.request(origin + "/api/me", { headers: { cookie } })).json()).account;
    const upgraded = await me(cookie + "; " + guestCookie);
    expect(upgraded).toEqual({ id: account.id, displayName: "Ana", anonymous: false });
    expect(await me(guestCookie)).toBeNull();
    expect(await me(cookie)).toEqual(upgraded);
    const logout = await api.request(origin + "/.auth/logout");
    expect(logout.headers.get("location")).toMatch(/^https:\/\/auth\.hanzpo\.com\/logout/);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    store.close();
  });
});
