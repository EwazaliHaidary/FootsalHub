import { usesNativeDemoStorage } from "./demoStorage";

const solar = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  timeZone: "Asia/Kabul", year: "numeric", month: "2-digit", day: "2-digit",
});
export const financeDate = new Intl.DateTimeFormat("fa-AF-u-ca-persian", {
  timeZone: "Asia/Kabul", year: "numeric", month: "long", day: "numeric",
});
export const financeTime = new Intl.DateTimeFormat("fa-AF", {
  timeZone: "Asia/Kabul", hour: "2-digit", minute: "2-digit",
});
export const expenseDate = (value) => new Date(value + "T12:00:00+04:30");
export const amountLabel = (minor) => (minor / 100).toLocaleString("fa-AF", { maximumFractionDigits: 2 }) + " افغانی";

export function readDemoFinance() {
  if (!usesNativeDemoStorage()) throw new Error("Not a packaged APK");
  const raw = globalThis.prompt("fh-demo-ledger-read-v1");
  const result = raw && JSON.parse(raw);
  if (!result || !["venues", "receipts", "expenses"].every((key) => Array.isArray(result[key]))) {
    throw new Error("Demo finance unavailable");
  }
  return result;
}

export function summarizeDemoFinance(data, venueId, period) {
  const units = {day: 3, month: 2, year: 1}[period];
  if (!units) throw new Error("Invalid period");
  const receipts = data.receipts.filter((row) => row.venueId === venueId);
  const expenses = data.expenses.filter((row) => row.venueId === venueId);
  const totals = { income: 0, expense: 0, net: 0 };
  const grouped = new Map();
  function record(date, type, value) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error("Invalid ledger value");
    const parts = Object.fromEntries(solar.formatToParts(date).map(({type, value}) => [type,value]));
    const key = [parts.year.padStart(4,"0"),parts.month,parts.day].slice(0,units).join("/");
    const group = grouped.get(key) || { key, income: 0, expense: 0, net: 0 };
    group[type] += value;
    group.net = group.income - group.expense;
    grouped.set(key, group);
    totals[type] += value;
  }
  for (const item of receipts) record(new Date(item.receivedAt), "income", item.amountMinor);
  for (const item of expenses) record(expenseDate(item.date), "expense", item.amountMinor);
  totals.net = totals.income - totals.expense;
  return { totals, groups: Array.from(grouped.values()).sort((a,b) => a.key.localeCompare(b.key)), receipts, expenses };
}
