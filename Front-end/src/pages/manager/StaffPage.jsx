import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { EmptyState } from "../../components/ui";
import { venueService } from "../../services/venueService";
import { Notice, ScopeHeader } from "./Scope";
import { useVenueScope } from "./useVenueScope";

const roles = { owner: "مالک", manager: "مدیر", receptionist: "پذیرش", finance_manager: "مدیر مالی" };
const defaults = { username: "", email: "", password: "", role: "receptionist", can_view_finances: false, can_record_payments: false, can_cancel_bookings: false };

export function StaffPage() {
  const scope = useVenueScope();
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  if (!scope.venue.access.staff) return <EmptyState title="مدیریت کارکنان فقط برای مالک سالن است" />;
  return <VenueStaff key={scope.venue.id} scope={scope} />;
}

function VenueStaff({ scope }) {
  const client = useQueryClient();
  const writing = useRef(false);
  const [draft, setDraft] = useState(defaults);
  const [success, setSuccess] = useState("");
  const venueId = scope.venue?.id;
  const memberships = useQuery({ queryKey: ["venue-memberships", venueId], queryFn: () => venueService.memberships(venueId), enabled: Boolean(venueId && scope.venue?.access.staff) });
  const refresh = () => { client.invalidateQueries({ queryKey: ["venue-memberships", venueId] }); client.invalidateQueries({ queryKey: ["managed-venues"] }); };
  const create = useMutation({
    networkMode: "always",
    retry: false,
    onSettled: () => { writing.current = false; },
    onError: () => setDraft((current) => ({ ...current, password: "" })),
    mutationFn: () => venueService.createStaff(venueId, draft), onSuccess: () => { setDraft(defaults); setSuccess("حساب کارمند و عضویت سالن ساخته شد."); refresh(); } });
  const update = useMutation({
    networkMode: "always",
    retry: false,
    onSettled: () => { writing.current = false; },
    mutationFn: ({ id, payload }) => venueService.updateMembership(id, payload), onSuccess: () => { setSuccess("مجوز کارمند ذخیره شد."); refresh(); } });
  const saving = create.isPending || update.isPending;
  const write = (mutation, args) => {
    if (writing.current) return;
    writing.current = true;
    setSuccess("");
    (mutation === create ? update : create).reset();
    mutation.mutate(args);
  };
  const writeError = create.error || update.error;
  const uncertain = writeError && !writeError.response;
  return <><ScopeHeader scope={scope} venuePickerDisabled={saving} title="کارکنان و مجوزها" subtitle="هر حساب تنها به سالن‌هایی دسترسی دارد که عضویت فعال دارند" />{uncertain ? <p className="form-error" role="alert">تغییر تأیید نشد. قبل از تلاش دوباره، عضویت‌های همین سالن را بررسی کنید.</p> : <Notice error={writeError || memberships.error} success={success} /> }<form className="dashboard-card records-form" onSubmit={(event) => { event.preventDefault(); write(create); }}><h3>ساخت حساب کارمند</h3><div className="form-grid"><label>نام کاربری<input disabled={saving} value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} required /></label><label>ایمیل<input disabled={saving} type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} required /></label><label>رمز عبور ابتدایی<input disabled={saving} type="password" autoComplete="new-password" value={draft.password} onChange={(event) => setDraft({ ...draft, password: event.target.value })} required /></label><label>نقش<select disabled={saving} value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })}><option value="manager">مدیر</option><option value="receptionist">پذیرش</option><option value="finance_manager">مدیر مالی</option></select></label></div><div className="permission-checks"><label><input disabled={saving} type="checkbox" checked={draft.can_view_finances} onChange={(event) => setDraft({ ...draft, can_view_finances: event.target.checked })} /> مشاهدهٔ معلومات مالی</label><label><input disabled={saving} type="checkbox" checked={draft.can_record_payments} onChange={(event) => setDraft({ ...draft, can_record_payments: event.target.checked })} /> ثبت پرداخت</label><label><input disabled={saving} type="checkbox" checked={draft.can_cancel_bookings} onChange={(event) => setDraft({ ...draft, can_cancel_bookings: event.target.checked })} /> لغو رزرو</label></div><button className="button button-primary" disabled={saving}>ساخت حساب</button></form><section className="dashboard-card"><h3>عضویت‌های سالن</h3>{memberships.isLoading ? <p className="loading-copy">در حال بارگذاری کارکنان…</p> : <div className="table-wrap"><table><thead><tr><th>حساب</th><th>نقش</th><th>مالی</th><th>پرداخت</th><th>لغو رزرو</th><th>فعال</th></tr></thead><tbody>{memberships.data?.map((member) => <StaffRow key={member.id} member={member} save={(payload) => write(update, { id: member.id, payload })} disabled={saving} />)}</tbody></table></div>}</section></>;
}

function StaffRow({ member, save, disabled }) {
  if (member.is_primary_manager) return <tr>
    <td><strong>{member.username}</strong><br /><small>{member.email}</small></td>
    <td>مدیر اصلی سالن<br /><small>تغییر فقط از پنل پلتفرم</small></td>
    <td>دارد</td><td>دارد</td><td>دارد</td><td>فعال</td>
  </tr>;
  const protectedRow = member.role === "owner";
  return <tr><td><strong>{member.username}</strong><br /><small>{member.email}</small></td><td><select value={member.role} disabled={disabled || protectedRow} onChange={(event) => save({ role: event.target.value })}>{Object.entries(roles).filter(([key]) => key !== "owner" || protectedRow).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></td>{[["can_view_finances", "مشاهدهٔ مالی"], ["can_record_payments", "ثبت پرداخت"], ["can_cancel_bookings", "لغو رزرو"]].map(([key, label]) => <td key={key}><input type="checkbox" aria-label={`${label} ${member.username}`} checked={member[key]} disabled={disabled || protectedRow} onChange={(event) => save({ [key]: event.target.checked })} /></td>)}<td><input type="checkbox" aria-label={`فعال ${member.username}`} checked={member.is_active} disabled={disabled || protectedRow} onChange={(event) => save({ is_active: event.target.checked })} /></td></tr>;
}
