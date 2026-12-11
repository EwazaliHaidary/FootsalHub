export function normalizeAfghanMobile(value) {
  const normalized = String(value ?? "").trim()
    .replace(/[۰-۹٠-٩]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10))
    .replace(/[ ()-]/g, "");
  const match = /^(?:\+?93|0093|0)(7\d{8})$/.exec(normalized);
  return match ? `+93${match[1]}` : null;
}
