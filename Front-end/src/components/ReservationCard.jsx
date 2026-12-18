import { useRef, useState } from "react";
import { Download } from "lucide-react";
import { downloadReservationPng, reservationFields } from "../services/reservationImage";

export function SaveReservationImage({ booking, fields }) {
  const [status, setStatus] = useState("idle");
  const locked = useRef(false);
  const saving = status === "saving";
  async function save() {
    if (locked.current) return;
    locked.current = true;
    setStatus("saving");
    try {
      setStatus(await downloadReservationPng(fields || reservationFields(booking), booking.reference || booking.id));
    } catch {
      setStatus("failed");
    } finally {
      locked.current = false;
    }
  }
  return (
    <div dir="rtl" lang="fa-AF">
      <button type="button" className="button button-outline" disabled={saving} onClick={save}>
        <Download size={17} aria-hidden="true" />
        {saving ? "در حال ساخت عکس…" : "ذخیرهٔ عکس رزرو"}
      </button>
      <div role="status">
        {status === "browser-requested" && <p className="muted">برای پیدا کردن عکس، بخش دانلودهای مرورگر را ببینید.</p>}
        {status === "android-requested" && <p className="muted">درخواست ذخیره به اندروید فرستاده شد. پس از پیام تأیید، عکس در پوشهٔ <bdi>Pictures/FootsalHub</bdi> است.</p>}
      </div>
      {status === "failed" && <p className="form-error" role="alert">عکس ذخیره نشد. دوباره کوشش کنید.</p>}
    </div>
  );
}

export function ReservationCard({ booking }) {
  const fields = reservationFields(booking);
  return (
    <section className="reservation-receipt" dir="rtl" lang="fa-AF" aria-label="کارت رزرو فوتسال">
      <h2>کارت رزرو فوتسال</h2>
      <dl>
        {fields.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>
        ))}
      </dl>
      <SaveReservationImage booking={booking} fields={fields} />
    </section>
  );
}
