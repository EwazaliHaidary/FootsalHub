const zone = "Asia/Kabul";
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
});
const timeFormatter = new Intl.DateTimeFormat("fa-AF", {
  timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const dateFormatter = new Intl.DateTimeFormat("fa-AF", {
  timeZone: zone, calendar: "persian", dateStyle: "full",
});

export function venueDate(value = new Date()) {
  const parts = Object.fromEntries(
    dayFormatter.formatToParts(new Date(value)).map(({ type, value }) => [type, value]),
  );
  return [parts.year, parts.month, parts.day].join("-");
}

export const venueTime = (value) => timeFormatter.format(new Date(value));
export const venueLongDate = (value) => dateFormatter.format(new Date(value));
