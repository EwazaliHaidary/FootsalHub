import { androidClient } from "../mobile/platform";
import { solarLabel } from "../utils/solarDate";

const kabuliTime = new Intl.DateTimeFormat("fa-AF", {
  timeZone: "Asia/Kabul", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const kabuliAmount = new Intl.NumberFormat("fa-AF", { maximumFractionDigits: 2 });
const venueTime = (value) => kabuliTime.format(new Date(value));

export function reservationFields(booking) {
  const status = {
    pending: "در انتظار تأیید",
    confirmed: "تأیید شده",
    cancelled: "لغو شده",
    completed: "تکمیل شده",
    rejected: "رد شده",
    no_show: "عدم حضور",
  }[booking.status] || "نامشخص";
  const fields = [
    ["شمارهٔ رزرو", String(booking.reference || booking.id)],
    ["سالون", booking.venue_name],
    ["زمین", booking.court_name],
    ["تاریخ شروع", solarLabel(booking.start_at)],
    ["شروع (وقت کابل)", venueTime(booking.start_at)],
    ["پایان (وقت کابل)", booking.end_at
      ? `${venueTime(booking.end_at)} • ${solarLabel(booking.end_at)}`
      : "ثبت نشده"],
    ["مدت", `${kabuliAmount.format(booking.duration_minutes)} دقیقه`],
    ["وضعیت", status],
    ["مبلغ نهایی", booking.agreed_price != null ? `${kabuliAmount.format(booking.agreed_price)} افغانی` : "در دسترس نیست"],
  ];
  return fields;
}

function wrap(context, source, maxWidth) {
  const words = String(source ?? "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const word of words) {
    if (!word) continue;
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const symbol of Array.from(word)) {
      if (line && context.measureText(line + symbol).width > maxWidth) {
        lines.push(line);
        line = "";
      }
      line += symbol;
    }
  }
  return [...lines, line];
}

export async function createReservationPng(fields) {
  const canvas = document.createElement("canvas");
  const width = 760;
  const scale = 2;
  const margin = 38;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable");
  context.font = "bold 27px system-ui, sans-serif";
  const rows = fields.map(([label, value]) => (
    [label, wrap(context, value, width - margin * 2)]
  ));
  const height = 125 + rows.reduce((total, [, lines]) => total + 84 + (lines.length - 1) * 36, 0);
  canvas.width = width * scale;
  canvas.height = height * scale;
  context.scale(scale, scale);
  context.fillStyle = "#f7faf9";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#134e4a";
  context.fillRect(0, 0, width, 98);
  context.textAlign = "right";
  context.direction = "rtl";
  context.fillStyle = "#ffffff";
  context.font = "bold 36px system-ui, sans-serif";
  context.fillText("کارت رزرو فوتسال", width - margin, 64);
  let y = 132;
  for (const [label, lines] of rows) {
    context.font = "20px system-ui, sans-serif";
    context.fillStyle = "#475569";
    context.fillText(label, width - margin, y);
    context.font = "bold 27px system-ui, sans-serif";
    context.fillStyle = "#0f172a";
    for (const line of lines) {
      y += 36;
      context.fillText(line, width - margin, y);
    }
    y += 48;
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG unavailable")), "image/png");
  });
}

export async function downloadReservationPng(fields, reference) {
  const blob = await createReservationPng(fields);
  const filename = `footsalhub-booking-${String(reference).replace(/[^a-z\d-]/gi, "")}.png`;
  if (androidClient && window.__footAndroid === true) {
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    if (window.prompt(`fh-save-png:${filename}`, encoded) !== "ok") throw new Error("PNG unavailable");
    return "android-requested";
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return "browser-requested";
}
