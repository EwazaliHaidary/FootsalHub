// The API returns a decimal string. Zero is a valid quoted price; an absent
// or malformed amount is never a reason to submit without explicit pricing.
export const hasQuote = (value) =>
  (typeof value === "string" || typeof value === "number") &&
  /^\d{1,10}(?:\.\d{1,2})?$/.test(String(value));
export const isBookableSlot = (item) => item?.status === "available" && hasQuote(item.price);
export const quotedPriceLabel = (value) =>
  hasQuote(value)
    ? `${Number(value).toLocaleString("fa-AF")} افغانی`
    : "قیمت در دسترس نیست";

export const sameSlotQuote = (selected, current) =>
  Boolean(isBookableSlot(selected) && isBookableSlot(current) && selected.start_at === current.start_at
    && Number(selected.price) === Number(current.price));
