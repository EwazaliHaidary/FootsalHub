import { afghanMonths, gregorianFromSolar, solarParts } from "../../utils/solarDate";

export function ScopeHeader({ scope, title, subtitle, children }) {
  return <div className="dashboard-intro"><div><p className="eyebrow">{scope.venue?.name || "مدیریت سالن"}</p><h2>{title}</h2><p>{subtitle}</p></div><div className="dashboard-actions">{scope.venues.length > 1 && <label className="select-control venue-picker"><span className="sr-only">انتخاب سالن</span><select value={scope.venue?.id || ""} onChange={(event) => scope.select(event.target.value)}>{scope.venues.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}{children}</div></div>;
}

export function SolarDateInput({ label, value, onChange }) {
  const parts = solarParts(value);
  const change = (key, raw) => {
    const next = { ...parts, [key]: Number(raw) };
    const iso = gregorianFromSolar(next.year, next.month, next.day);
    if (iso) onChange(iso);
  };
  return <label className="solar-date-input"><span>{label}</span><span className="solar-date-fields"><select aria-label={`${label} روز`} value={parts.day} onChange={(event) => change("day", event.target.value)}>{Array.from({ length: 31 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select><select aria-label={`${label} ماه`} value={parts.month} onChange={(event) => change("month", event.target.value)}>{afghanMonths.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select><select aria-label={`${label} سال`} value={parts.year} onChange={(event) => change("year", event.target.value)}>{Array.from({ length: 21 }, (_, index) => parts.year - 10 + index).map((year) => <option key={year} value={year}>{year}</option>)}</select></span></label>;
}

export function Notice({ error, success }) {
  if (error) return <p role="alert" className="form-error">{error.response?.data?.error?.message || "درخواست انجام نشد. معلومات را بررسی کنید."}</p>;
  if (success) return <p role="status" className="success-copy">{success}</p>;
  return null;
}
