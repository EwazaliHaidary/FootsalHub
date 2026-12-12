import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { EmptyState } from "../../components/ui";
import { venueService } from "../../services/venueService";
import { Notice, ScopeHeader } from "./Scope";
import { useVenueScope } from "./useVenueScope";

const roles = { owner: "مالک", manager: "مدیر", receptionist: "پذیرش", finance_manager: "مدیر مالی" };
const defaults = { username: "", email: "", password: "", role: "receptionist", can_view_finances: false, can_record_payments: false, can_cancel_bookings: false };

export function StaffPage() {
  const scope = useVenueScope();
  const client = useQueryClient();
  const [draft, setDraft] = useState(defaults);
  const [success, setSuccess] = useState("");
  const venueId = scope.venue?.id;
  const memberships = useQuery({ queryKey: ["venue-memberships", venueId], queryFn: () => venueService.memberships(venueId), enabled: Boolean(venueId && scope.venue?.access.staff) });
  const refresh = () => { client.invalidateQueries({ queryKey: ["venue-memberships", venueId] }); client.invalidateQueries({ queryKey: ["managed-venues"] }); };
  const create = useMutation({ mutationFn: () => venueService.createStaff(venueId, draft), onSuccess: () => { setDraft(defaults); setSuccess("حساب کارمند و عضویت سالن ساخته شد."); refresh(); } });
  const update = useMutation({ mutationFn: ({ id, payload }) => venueService.updateMembership(id, payload), onSuccess: () => { setSuccess("مجوز کارمند ذخیره شد."); refresh(); } });
  if (scope.isLoading) return <p className="loading-copy">در حال بارگذاری…</p>;
  if (!scope.venue) return <EmptyState title="سالنی در دسترس نیست" />;
  if (!scope.venue.access.staff) return <EmptyState title="مدیریت کارکنان فقط برای مالک سالن است" />;
  return <><ScopeHeader scope={scope} title="کارکنان و مجوزها" subtitle="هر حساب تنها به سالن‌هایی دسترسی دارد که عضویت فعال دارند" /><Notice error={create.error || update.error || memberships.error} success={success} /><form className="dashboard-card records-form" onSubmit={(event) => { event.preventDefault(); setSuccess(""); create.mutate(); }}><h3>ساخت حساب کارمند</h3><div className="form-grid"><label>نام کاربری<input value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} required /></label><label>ایمیل<input type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} required /></label><label>رمز عبور ابتدایی<input type="password" value={draft.password} onChange={(event) => setDraft({ ...draft, password: event.target.value })} required /></label><label>نقش<select value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })}><option value="manager">مدیر</option><option value="receptionist">پذیرش</option><option value="finance_manager">مدیر مالی</option></select></label></div><div className="permission-checks"><label><input type="checkbox" checked={draft.can_view_finances} onChange={(event) => setDraft({ ...draft, can_view_finances: event.target.checked })} /> مشاهدهٔ معلومات مالی</label><label><input type="checkbox" checked={draft.can_record_payments} onChange={(event) => setDraft({ ...draft, can_record_payments: event.target.checked })} /> ثبت پرداخت</label><label><input type="checkbox" checked={draft.can_cancel_bookings} onChange={(event) => setDraft({ ...draft, can_cancel_bookings: event.target.checked })} /> لغو رزرو</label></div><button className="button button-primary" disabled={create.isPending}>ساخت حساب</button></form><section className="dashboard-card"><h3>عضویت‌های سالن</h3>{memberships.isLoading ? <p className="loading-copy">در حال بارگذاری کارکنان…</p> : <div className="table-wrap"><table><thead><tr><th>حساب</th><th>نقش</th><th>مالی</th><th>پرداخت</th><th>لغو رزرو</th><th>فعال</th></tr></thead><tbody>{memberships.data?.map((member) => <StaffRow key={member.id} member={member} save={(payload) => update.mutate({ id: member.id, payload })} disabled={update.isPending} />)}</tbody></table></div>}</section></>;
}

function StaffRow({ member, save, disabled }) {
  const protectedRow = member.role === "owner";
  return <tr><td><strong>{member.username}</strong><br /><small>{member.email}</small></td><td><select value={member.role} disabled={disabled || protectedRow} onChange={(event) => save({ role: event.target.value })}>{Object.entries(roles).filter(([key]) => key !== "owner" || protectedRow).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></td>{[["can_view_finances", "مشاهدهٔ مالی"], ["can_record_payments", "ثبت پرداخت"], ["can_cancel_bookings", "لغو رزرو"]].map(([key, label]) => <td key={key}><input type="checkbox" aria-label={`${label} ${member.username}`} checked={member[key]} disabled={disabled || protectedRow} onChange={(event) => save({ [key]: event.target.checked })} /></td>)}<td><input type="checkbox" aria-label={`فعال ${member.username}`} checked={member.is_active} disabled={disabled || protectedRow} onChange={(event) => save({ is_active: event.target.checked })} /></td></tr>;
}
