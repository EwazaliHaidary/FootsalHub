import { Link2 } from "lucide-react";
import { useEffect, useState } from "react";

import { androidClient, demoClient } from "./platform";

export default function AndroidServerButton() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (!androidClient || demoClient) return;
    const sync = () => setEnabled(window.__footAndroid === true && window.__footCanChangeServer === true);
    sync();
    window.addEventListener("fh-android-ready", sync);
    return () => window.removeEventListener("fh-android-ready", sync);
  }, []);
  if (!enabled) return null;
  return <button type="button" className="app-theme-toggle" aria-label="تغییر سرور" title="تغییر سرور"
    onClick={() => { window.prompt("fh-change-server", ""); }}>
    <Link2 size={19} aria-hidden="true" />
  </button>;
}
