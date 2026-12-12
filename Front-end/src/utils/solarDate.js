export const afghanMonths = ["حمل", "ثور", "جوزا", "سرطان", "اسد", "سنبله", "میزان", "عقرب", "قوس", "جدی", "دلو", "حوت"];

const solarFormatter = new Intl.DateTimeFormat("en-US-u-ca-persian", { timeZone: "Asia/Kabul", year: "numeric", month: "numeric", day: "numeric" });

export function solarParts(value) {
  const date = value.length > 10 ? new Date(value) : new Date(`${value.slice(0, 10)}T12:00:00+04:30`);
  const parts = solarFormatter.formatToParts(date);
  const numbers = Object.fromEntries(parts.filter((part) => ["year", "month", "day"].includes(part.type)).map((part) => [part.type, Number(part.value)]));
  return numbers;
}

export function solarLabel(value) {
  if (!value) return "—";
  const { year, month, day } = solarParts(value);
  return `${day} ${afghanMonths[month - 1]} ${year}`;
}

export function gregorianFromSolar(year, month, day) {
  const approximate = new Date(Date.UTC(Number(year) + 621, 2, 1));
  for (let offset = 0; offset < 390; offset += 1) {
    const current = new Date(approximate.getTime() + offset * 86400000);
    const iso = current.toISOString().slice(0, 10);
    const parts = solarParts(iso);
    if (parts.year === Number(year) && parts.month === Number(month) && parts.day === Number(day)) return iso;
  }
  return null;
}

export function addGregorianDays(iso, days) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function kabulToday() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kabul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
