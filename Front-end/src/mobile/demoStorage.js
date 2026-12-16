// Ordinary browser previews remain in memory. Only the offline APK has this origin.
export const usesNativeDemoStorage = () => globalThis.location?.origin === "https://footsalhub-demo.invalid"
  && globalThis.location.pathname === "/__fh_app/index.html";

export function readDemoStorage() {
  if (!usesNativeDemoStorage()) return { revision: null, state: null };
  const raw = globalThis.prompt("fh-demo-sqlite-read-v1");
  if (raw == null) throw new Error("Demo storage unavailable");
  const snapshot = JSON.parse(raw);
  if (!Number.isSafeInteger(snapshot?.revision) || snapshot.revision < 0) throw new Error("Invalid demo revision");
  return snapshot;
}

export function writeDemoStorage(revision, state) {
  if (revision === null && !usesNativeDemoStorage()) return null;
  const response = globalThis.prompt("fh-demo-sqlite-write-v1", JSON.stringify({ revision, state }));
  if (response !== String(revision + 1)) throw new Error("Demo storage write failed");
  return revision + 1;
}
