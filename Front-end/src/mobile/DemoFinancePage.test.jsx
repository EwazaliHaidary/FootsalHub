import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import DemoFinancePage from "./DemoFinancePage";
import { readDemoFinance } from "./demoFinance";

vi.mock("./demoFinance", async (importOriginal) => ({
  ...(await importOriginal()),
  readDemoFinance: vi.fn(),
}));

afterEach(() => {cleanup(); vi.resetAllMocks();});

test("the read-only sample switches periods and never shows another hall's receipt", async () => {
  readDemoFinance.mockReturnValue({
    venues: [{id: 1, name: "سالون الف"}, {id: 2, name: "سالون ب"}],
    receipts: [
      {venueId:1, reference:"TEST-A",receivedAt:"2026-03-20T19:29:00Z",amountMinor:50000},
      {venueId:2, reference:"TEST-B",receivedAt:"2026-03-20T19:31:00Z",amountMinor:80000},
    ],
    expenses: [{venueId:2,date:"2026-03-21",title:"مصرف آزمایشی",amountMinor:90000}],
  });
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><DemoFinancePage /></QueryClientProvider>);
  expect(await screen.findByText("TEST-A")).toBeInTheDocument();
  expect(screen.queryByText("TEST-B")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("بازهٔ نمایش"),{target:{value:"year"}});
  expect(screen.getByRole("heading",{name:"۱۴۰۴"})).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("سالون آزمایشی"),{target:{value:"2"}});
  expect(screen.getByRole("heading",{name:"۱۴۰۵"})).toBeInTheDocument();
  expect(screen.queryByText("TEST-A")).not.toBeInTheDocument();
  expect(screen.getByText("TEST-B")).toBeInTheDocument();
  expect(screen.getByText(/زیان:/)).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:/ثبت/})).not.toBeInTheDocument();
  expect(readDemoFinance).toHaveBeenCalledTimes(1);
  client.clear();
});
