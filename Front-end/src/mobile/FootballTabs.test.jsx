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
    const tabs = ["خانه", "سالون‌ها", "رزروهای من", "حساب من"];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
      if (this.classList.contains("app-tab-ball")) return { left: Number.parseFloat(this.style.left) || 0 };
      if (this.tagName === "NAV") return { left: 0, width: 400 };
      return { left: 300 - 100 * tabs.indexOf(this.textContent), width: 100 };
    });
    const { container } = render(<MemoryRouter><Shell /></MemoryRouter>);
    const ball = container.querySelector(".app-tab-ball");
    expect(ball.style.left).toBe("350px");
    const animate = vi.fn(() => ({ cancel: vi.fn(), playState: "running" }));
    ball.animate = animate;
    const stages = [1, 0, 2, 0, 3, 1, 2, 1, 3, 2, 3, 0];
    for (const [step, tab] of stages.entries()) {
      fireEvent.click(screen.getByRole("link", { name: tabs[tab] }));
      expect(ball.style.left).toBe(`${350 - tab * 100}px`);
      expect(container.querySelector(".app-tab-ball")).toBe(ball);
      if (reduced) expect(animate).not.toHaveBeenCalled();
      else {
        expect(animate).toHaveBeenCalledTimes(step + 1);
        const frames = animate.mock.calls[step][0];
        expect(frames.map((frame) => frame.offset)).toEqual([0,.24,.48,.60,.73,.83,.95,1]);
        expect(frames[1].transform).toContain("-43px");
      }
    }
  });
}
