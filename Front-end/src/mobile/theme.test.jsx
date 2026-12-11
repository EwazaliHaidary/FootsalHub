import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AndroidThemeProvider, ThemeButton } from "./theme";

vi.mock("./platform", () => ({ androidClient: true }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.fhTheme;
});

test("starts with system appearance, saves a manual choice and restores it", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const contents = <AndroidThemeProvider><ThemeButton /></AndroidThemeProvider>;
  const view = render(contents);
  expect(document.documentElement.dataset.fhTheme).toBe("dark");
  fireEvent.click(screen.getByRole("button", { name: "فعال‌کردن حالت روز" }));
  expect(document.documentElement.dataset.fhTheme).toBe("light");
  view.unmount();
  render(contents);
  expect(document.documentElement.dataset.fhTheme).toBe("light");
});
