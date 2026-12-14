import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { SolarDateInput } from "./Scope";

afterEach(cleanup);

function DateForm({ initialValue }) {
  const [value, setValue] = useState(initialValue);
  return <>
    <SolarDateInput label="روز تعطیلی" value={value} onChange={setValue} />
    <output>{value}</output>
  </>;
}

const control = (part) => screen.getByRole("combobox", { name: `روز تعطیلی ${part}` });
const select = (part, value) => fireEvent.change(control(part), { target: { value } });

test("switches from a 31-day Afghan month to a 30-day month", () => {
  render(<DateForm initialValue="2026-09-22" />);
  expect(control("روز")).toHaveValue("31");
  select("ماه", "7");
  expect(control("ماه")).toHaveValue("7");
  expect(control("روز")).toHaveValue("30");
  expect(control("روز").options).toHaveLength(30);
  expect(screen.getByRole("status")).toHaveTextContent("2026-10-22");
});

test("clamps leap-day Hoot on a non-leap year and restores the valid choices", () => {
  render(<DateForm initialValue="2025-03-20" />);
  expect(control("روز")).toHaveValue("30");
  select("سال", "1404");
  expect(control("سال")).toHaveValue("1404");
  expect(control("روز")).toHaveValue("29");
  expect(control("روز").options).toHaveLength(29);
  expect(screen.getByRole("status")).toHaveTextContent("2026-03-20");
  select("سال", "1403");
  expect(control("روز").options).toHaveLength(30);
  select("روز", "30");
  expect(screen.getByRole("status")).toHaveTextContent("2025-03-20");
});
