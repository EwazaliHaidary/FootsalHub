import { androidClient, demoClient } from "./platform";

const key = "futsalhub-account-used";
export function hasUsedAndroidAccount() {
  try { return localStorage.getItem(key) === "1"; } catch { return false; }
}

export function markAndroidAccountUsed() {
  if (!androidClient || demoClient) return;
  try { localStorage.setItem(key, "1"); } catch { /* An optional onboarding hint only. */ }
}
