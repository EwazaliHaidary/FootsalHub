// One pending request per form; identical retries reuse the identifier, even
// if the first response was lost. No draft information goes into browser storage.
export function prepareFinanceSubmission(current, venueId, payload) {
  const signature = JSON.stringify([venueId, payload]);
  if (current?.signature === signature) return current;
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const id = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return { signature, request_id: [id.slice(0, 8), id.slice(8, 12), id.slice(12, 16), id.slice(16, 20), id.slice(20)].join("-") };
}
