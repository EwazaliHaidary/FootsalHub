import { useMemo } from "react";

import { afghanMonths, gregorianFromSolar, solarParts } from "../../utils/solarDate";

export function ScopeHeader({ scope, title, subtitle, children, venuePickerDisabled = false }) {
  return <div className="dashboard-intro"><div><p className="eyebrow">{scope.venue?.name || "مدیریت سالن"}</p><h2>{title}</h2><p>{subtitle}</p></div><div className="dashboard-actions">{scope.venues.length > 1 && <label className="select-control venue-picker"><span className="sr-only">انتخاب سالن</span><select disabled={venuePickerDisabled} value={scope.venue?.id || ""} onChange={(event) => scope.select(event.target.value)}>{scope.venues.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}{children}</div></div>;
}

function daysInSolarMonth(year, month) {
  if (month <= 6) return 31;
  if (month < 12) return 30;
  return gregorianFromSolar(year, 12, 30) ? 30 : 29;
}

export function SolarDateInput({ label, value, onChange, disabled = false }) {
  const { year, month, day } = solarParts(value);
  const maxDay = useMemo(() => daysInSolarMonth(year, month), [year, month]);
  const change = (key, raw) => {
    const next = { year, month, day, [key]: Number(raw) };
    const nextMax = next.year === year && next.month === month
      ? maxDay : daysInSolarMonth(next.year, next.month);
    const iso = gregorianFromSolar(next.year, next.month, Math.min(next.day, nextMax));
    if (iso) onChange(iso);
  };
  return <div className="solar-date-input" role="group" aria-label={label}>
    <span>{label}</span>
    <span className="solar-date-fields">
      <select disabled={disabled} aria-label={`${label} روز`} value={day} onChange={(event) => change("day", event.target.value)}>
        {Array.from({ length: maxDay }, (_, index) => index + 1).map((number) => <option key={number} value={number}>{number}</option>)}
      </select>
      <select disabled={disabled} aria-label={`${label} ماه`} value={month} onChange={(event) => change("month", event.target.value)}>
        {afghanMonths.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
      </select>
      <select disabled={disabled} aria-label={`${label} سال`} value={year} onChange={(event) => change("year", event.target.value)}>
        {Array.from({ length: 21 }, (_, index) => year - 10 + index).map((number) => <option key={number} value={number}>{number}</option>)}
      </select>
    </span>
  </div>;
}

export function Notice({ error, success }) {
  if (error) return <p role="alert" className="form-error">{error.response?.data?.error?.message || "درخواست انجام نشد. معلومات را بررسی کنید."}</p>;
  if (success) return <p role="status" className="success-copy">{success}</p>;
  return null;
}
