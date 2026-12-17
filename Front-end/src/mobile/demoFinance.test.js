// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, test, vi } from "vitest";
import { readDemoFinance, summarizeDemoFinance } from "./demoFinance";

const seed = readFileSync(new URL("../../../Android/demo/ledger.sql", import.meta.url), "utf8");
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE demo_state(revision INTEGER, payload TEXT); INSERT INTO demo_state VALUES(7,'previous');");
  db.exec(seed);
  const data = {
    venues: db.prepare("SELECT id,name FROM demo_ledger_venue").all(),
    receipts: db.prepare(`SELECT b.venue_id AS venueId, b.reference, b.start_at AS startAt, b.agreed_minor AS agreedMinor,
      p.paid_at AS receivedAt,p.amount_minor AS amountMinor FROM demo_ledger_payment p JOIN demo_ledger_booking b ON p.booking_ref=b.reference`).all(),
    expenses: db.prepare("SELECT venue_id AS venueId, expense_date AS date, title,amount_minor AS amountMinor FROM demo_ledger_expense").all(),
  };
  return { db, data };
}

afterEach(() => vi.unstubAllGlobals());

test("SQLite fixture preserves old account state and rejects unlinked receipts", () => {
  const { db, data } = fixture();
  try {
    expect(db.prepare("SELECT * FROM demo_state").get()).toEqual({revision: 7,payload:"previous"});
    expect(data.receipts.map((r) => r.amountMinor)).toEqual(data.receipts.map((r) => r.agreedMinor));
    expect(() => db.exec("INSERT INTO demo_ledger_payment VALUES (99,'MISSING','2026-03-20T19:29:00Z',50000)")).toThrow();
    expect(db.prepare("PRAGMA integrity_check").get().integrity_check).toBe("ok");
  } finally { db.close(); }
});

test("payments at 23:59 and 00:01 Kabul land in the correct Solar Hijri periods", () => {
  const { db, data } = fixture();
  try {
    const { totals, groups } = summarizeDemoFinance(data, 1, "day");
    expect(totals).toEqual({ income: 130000, expense: 90000, net: 40000 });
    expect(groups).toEqual([
      { key: "1404/12/29", income: 50000, expense: 0, net: 50000 },
      { key: "1405/01/01", income: 80000, expense: 90000, net: -10000 },
    ]);
    expect(summarizeDemoFinance(data, 1, "month").groups.map(r => r.key)).toEqual(["1404/12", "1405/01"]);
    expect(summarizeDemoFinance(data, 1, "year").groups.map(r => r.key)).toEqual(["1404", "1405"]);
    expect(summarizeDemoFinance(data, 2, "day").totals).toEqual({ income: 45000, expense: 10000, net: 35000 });
    expect(summarizeDemoFinance(data, 1, "day").receipts.map(r=>r.reference)).not.toContain("SAMPLE-03");
  } finally { db.close(); }
});

test("native ledger reads only from the offline APK origin, never with a network fallback", () => {
  const prompt = vi.fn(() => JSON.stringify({ venues: [], receipts: [], expenses: [] }));
  vi.stubGlobal("location", {origin:"https://other.invalid",pathname:"/__fh_app/index.html"});
  vi.stubGlobal("prompt", prompt);
  expect(readDemoFinance).toThrow();
  expect(prompt).not.toHaveBeenCalled();
  vi.stubGlobal("location", {origin:"https://footsalhub-demo.invalid",pathname:"/__fh_app/index.html"});
  expect(readDemoFinance()).toEqual({venues:[], receipts:[], expenses:[]});
  expect(prompt).toHaveBeenCalledExactlyOnceWith("fh-demo-ledger-read-v1");
});
