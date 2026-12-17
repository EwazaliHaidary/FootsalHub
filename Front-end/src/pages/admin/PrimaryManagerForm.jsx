import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { platformService } from "../../services/platformService";

const blank = { venue: "", mode: "new", username: "", email: "", password: "" };
const fieldMessages = (value) =>
  typeof value === "string" ? [value] : Object.values(value || {}).flatMap(fieldMessages);

export default function PrimaryManagerForm() {
  const cache = useQueryClient();
  const [form, setForm] = useState(blank);
  const [saved, setSaved] = useState(null);
  const venues = useQuery({ queryKey: ["platform-primary-manager-venues"], queryFn: platformService.primaryManagerVenues });
  const assignment = useMutation({
    mutationFn: () => platformService.assignPrimaryManager({
      venue_id: Number(form.venue),
      ...(form.mode === "new"
        ? { new_account: { username: form.username, email: form.email, password: form.password } }
        : { existing_username: form.username }),
    }).catch((error) => {
      // Do not retain the Axios request (which contains the initial password).
      throw new Error(fieldMessages(error.response?.data?.error?.fields).join(" ")
        || "مدیر ثبت نشد. لطفاً صفحه را تازه کنید و دوباره بررسی کنید.");
    }),
    onSuccess: (result) => {
      setSaved(result);
      setForm(blank);
      cache.setQueryData(["platform-primary-manager-venues"], (rows) => rows?.map((row) =>
        row.id === result.venue_id ? { ...row, manager_username: result.manager_username } : row));
      cache.invalidateQueries({ queryKey: ["platform-primary-manager-venues"] });
      cache.invalidateQueries({ queryKey: ["platform-users"] });
      cache.invalidateQueries({ queryKey: ["platform-overview"] });
    },
    onSettled: () => setForm((previous) => ({ ...previous, password: "" })),
  });
  const selected = venues.data?.find((row) => String(row.id) === form.venue);
  const update = (key, value) => setForm((previous) => ({ ...previous, [key]: value }));

  return (
    <form className="dashboard-card records-form" onSubmit={(event) => {
      event.preventDefault();
      if (!selected || selected.manager_username || assignment.isPending) return;
      setSaved(null);
      assignment.mutate();
    }}>
      <h3>تعیین مدیر اصلی سالن</h3>
      <p>یک سالن موجود و حساب مدیر آن را تعیین کنید. این حساب در نسخهٔ Android Connect هم قابل استفاده است.</p>
      {venues.isError && <p role="alert" className="form-error">فهرست سالن‌ها باز نشد. <button type="button" onClick={() => venues.refetch()}>تلاش دوباره</button></p>}
      {venues.isSuccess && !venues.data.length && <p>ابتدا یک سالن ثبت کنید.</p>}
      <fieldset className="form-grid" disabled={assignment.isPending || !venues.isSuccess}>
        <label>انتخاب سالن
          <select value={form.venue} required onChange={(event) => update("venue", event.target.value)}>
            <option value="">{venues.isLoading ? "در حال بارگذاری…" : "یک سالن را انتخاب کنید"}</option>
            {venues.data?.map((row) => <option key={row.id} value={row.id}>{row.name} ({row.city || "شهر ثبت نشده"}، {row.id})</option>)}
          </select>
        </label>
        {selected?.manager_username
          ? <p>مدیر اصلی فعلی: <bdi>{selected.manager_username}</bdi></p>
          : selected && <>
            <label>نوع حساب مدیر
              <select value={form.mode} onChange={(event) => setForm({ ...blank, venue: form.venue, mode: event.target.value })}>
                <option value="new">ساخت حساب تازه</option>
                <option value="existing">حساب موجود</option>
              </select>
            </label>
            <label>نام کاربری مدیر<input dir="ltr" value={form.username} maxLength={150} autoComplete="off" required onChange={(event) => update("username", event.target.value)} /></label>
            {form.mode === "new" && <>
              <label>ایمیل مدیر<input dir="ltr" type="email" value={form.email} maxLength={254} required onChange={(event) => update("email", event.target.value)} /></label>
              <label>رمز حساب مدیر<input dir="ltr" type="password" autoComplete="new-password" value={form.password} maxLength={128} required onChange={(event) => update("password", event.target.value)} /></label>
            </>}
          </>}
      </fieldset>
      {assignment.isError && <p role="alert" className="form-error">{assignment.error.message}</p>}
      {saved && <p role="status" className="success-copy"><bdi>{saved.manager_username}</bdi> به‌عنوان مدیر اصلی «{saved.venue_name}» ثبت شد.</p>}
      <button type="submit" className="button button-dark" disabled={!selected || !!selected.manager_username || assignment.isPending}>
        {assignment.isPending ? "در حال ثبت…" : "ثبت مدیر اصلی"}
      </button>
    </form>
  );
}

