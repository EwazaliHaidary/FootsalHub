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

test("re-centers the ball if the phone rotates during a bounce, then animates the next tap", () => {
  let width = 400;
  let notify;
  vi.stubGlobal("matchMedia", () => ({matches: false}));
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback) { notify = callback; }
    observe() {}
    disconnect() {}
  });
  const labels = ["خانه", "سالون‌ها", "رزروهای من", "حساب من"];
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function () {
    if (this.classList.contains("app-tab-ball")) return { left: Number.parseFloat(this.style.left) || 0 };
    if (this.tagName === "NAV") return { left: 0, width };
    return { left: (3 - labels.indexOf(this.textContent)) * width/4, width: width/4 };
  });
  const { container } = render(<MemoryRouter><Shell /></MemoryRouter>);
  const ball = container.querySelector(".app-tab-ball");
  const cancel = vi.fn();
  ball.animate = vi.fn(() => ({ cancel, playState: "running" }));
  fireEvent.click(screen.getByRole("link", { name: labels[1] }));
  expect(ball.style.left).toBe("250px");
  notify([{ contentRect: { width } }]); // Initial observation is not a resize.
  expect(cancel).not.toHaveBeenCalled();

  width = 720;
  notify([{ contentRect: { width } }]);
  expect(ball.style.left).toBe("450px");
  expect(cancel).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("link", { name: labels[0] }));
  expect(ball.style.left).toBe("630px");
  expect(ball.animate).toHaveBeenCalledTimes(2);
});

test.each([
  ["/", 0, "page", true],
  ["/venues", 1, "page", true],
  ["/venues/grand-arena", 1, "location", true],
  ["/book/grand-arena", 1, "location", true],
  ["/account/bookings?page=2", 2, "page", true],
  ["/account/bookings/29", 2, "location", true],
  ["/booking-confirmed", 2, "location", true],
  ["/account", 3, "page", true],
  ["/account/settings", 3, "location", true],
  ["/login", 3, "page", false],
  ["/register", 3, "location", false],
  ["/contact", 0, "location", false],
])("announces exactly the visually selected section at %s", (route, index, aria, user) => {
  const { container } = render(<MemoryRouter initialEntries={[route]}>
    <RouteTabs user={user ? { id: 29 } : null} />
  </MemoryRouter>);
  const links = screen.getAllByRole("link");
  expect(container.querySelectorAll("[aria-current]")).toHaveLength(1);
  expect(links[index]).toHaveAttribute("aria-current", aria);
  expect(links[index]).toHaveClass("selected-tab");
});

function RouteTabs({ user }) {
  return <FootballTabs pathname={useLocation().pathname} user={user} />;
}
