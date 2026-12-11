import { useState } from "react";
import { Download } from "lucide-react";
import { downloadReservationPng, reservationFields } from "../services/reservationImage";

export function SaveReservationImage({ booking, fields }) {
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      await downloadReservationPng(fields || reservationFields(booking), booking.reference || booking.id);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div dir="rtl" lang="fa-AF">
      <button type="button" className="button button-outline" disabled={saving} onClick={save}>
        <Download size={17} aria-hidden="true" />
        {saving ? "در حال ساخت عکس…" : "ذخیرهٔ عکس رزرو"}
      </button>
      {failed && <p className="form-error" role="alert">عکس ذخیره نشد. دوباره کوشش کنید.</p>}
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
