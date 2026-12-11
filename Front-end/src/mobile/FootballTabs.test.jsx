import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import FootballTabs from "./FootballTabs";

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function Shell() {
  return <FootballTabs pathname={useLocation().pathname} user={{ id: 12 }} />;
}

for (const reduced of [false, true]) {
  test(`moves the ball to the selected RTL tab (reduced motion: ${reduced})`, () => {
    vi.stubGlobal("matchMedia", () => ({matches: reduced}));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
      if (this.classList.contains("app-tab-ball")) return { left: Number.parseFloat(this.style.left) || 0 };
      if (this.tagName === "NAV") return { left: 0, width: 400 };
      return { left: this.textContent === "خانه" ? 300 : 200, width: 100 };
    });
    const { container } = render(<MemoryRouter><Shell /></MemoryRouter>);
    const ball = container.querySelector(".app-tab-ball");
    expect(ball.style.left).toBe("350px");
    const animate = vi.fn(() => ({ cancel: vi.fn(), playState: "running" }));
    ball.animate = animate;
    fireEvent.click(screen.getByRole("link", { name: "سالون‌ها" }));
    expect(ball.style.left).toBe("250px");
    if (reduced) expect(animate).not.toHaveBeenCalled();
    else expect(animate.mock.calls[0][0].map((frame) => frame.offset)).toEqual([0,.24,.48,.60,.73,.83,.95,1]);
  });
}
