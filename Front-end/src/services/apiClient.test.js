import { afterEach, expect, it } from "vitest";
import { apiClient, endSession, refreshSession } from "./apiClient";

const originalAdapter = apiClient.defaults.adapter;
afterEach(() => { apiClient.defaults.adapter = originalAdapter; });

it("finishes an active cookie renewal before logout and starts no new renewal during logout", async () => {
  const paths = [];
  let finishRenewal, finishLogout;
  const waitingForRenewal = new Promise((resolve) => { finishRenewal = resolve; });
  const waitingForLogout = new Promise((resolve) => { finishLogout = resolve; });
  apiClient.defaults.adapter = async (config) => {
    paths.push(config.url);
    if (config.url === "/auth/token/refresh/") await waitingForRenewal;
    if (config.url === "/auth/logout/") await waitingForLogout;
    if (config.url === "/bookings/") throw Object.assign(new Error("expired"), { config, response: { status: 401 } });
    return { config, status: 200, headers: {}, data: {} };
  };

  const renewing = refreshSession();
  const ending = endSession();
  expect(endSession()).toBe(ending);
  await expect(apiClient.get("/bookings/")).rejects.toThrow("expired");
  expect(paths).toEqual(["/auth/token/refresh/", "/bookings/"]);
  finishRenewal();
  await renewing;
  await expect(apiClient.get("/bookings/")).rejects.toThrow("expired");
  finishLogout();
  await ending;
  expect(paths.filter((path) => path === "/auth/token/refresh/")).toHaveLength(1);
  expect(paths.filter((path) => path === "/auth/logout/")).toHaveLength(1);
  expect(paths.indexOf("/auth/logout/")).toBeGreaterThan(paths.indexOf("/auth/token/refresh/"));
});
