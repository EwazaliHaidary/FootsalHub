import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import AndroidServerButton from "./AndroidServerButton";

const platform = vi.hoisted(() => ({ androidClient: true, demoClient: false }));
vi.mock("./platform", () => platform);

afterEach(() => {
  cleanup();
  delete window.__footAndroid;
  delete window.__footCanChangeServer;
  platform.androidClient = true;
  platform.demoClient = false;
  vi.restoreAllMocks();
});
test("only exposes the native server control after Android Connect advertises support", () => {
  const prompt = vi.spyOn(window, "prompt").mockReturnValue("ok");
  render(<AndroidServerButton />);
  expect(screen.queryByRole("button")).toBeNull();
  window.__footAndroid = true;
  window.__footCanChangeServer = true;
  fireEvent(window, new Event("fh-android-ready"));
  fireEvent.click(screen.getByRole("button", { name: "تغییر سرور" }));
  expect(prompt).toHaveBeenCalledOnce();
  expect(prompt).toHaveBeenCalledWith("fh-change-server", "");
});
test("does not expose reconfiguration on web, Demo, or a fixed Android server", () => {
  window.__footAndroid = true;
  window.__footCanChangeServer = false;
  expect(render(<AndroidServerButton />).queryByRole("button")).toBeNull();
  cleanup();
  window.__footCanChangeServer = true;
  platform.demoClient = true;
  expect(render(<AndroidServerButton />).queryByRole("button")).toBeNull();
  cleanup();
  platform.demoClient = false;
  platform.androidClient = false;
  expect(render(<AndroidServerButton />).queryByRole("button")).toBeNull();
});
