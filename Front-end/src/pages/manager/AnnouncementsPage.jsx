import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { AnnouncementPages } from "../../components/VenueAnnouncementList";
import { useAuth } from "../../hooks/useAuth";
import { announcementService } from "../../services/announcementService";
import { addGregorianDays, kabulToday, solarLabel } from "../../utils/solarDate";
import { Notice, ScopeHeader, SolarDateInput } from "./Scope";
import { useVenueScope } from "./useVenueScope";

const blank = () => {
  const today = kabulToday();
  return { title: "", body: "", starts_on: today, ends_on: addGregorianDays(today, 7), is_published: false };
};

function Status({ item }) {
  const today = kabulToday();
  if (!item.is_published) return "پیش‌نویس";
  if (today < item.starts_on) return "زمان‌بندی‌شده";
  if (today > item.ends_on) return "پایان‌یافته";
  return "منتشرشده";
}

function AnnouncementEditor({ venue, userId }) {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [fields, setFields] = useState(blank);
  const queryClient = useQueryClient();
  const managerPrefix = ["managed-announcements", userId, venue.id];
  const list = useQuery({
    queryKey: [...managerPrefix, page],
    queryFn: () => announcementService.managedList(venue.id, page),
  });
  const save = useMutation({
    mutationFn: () => announcementService.save(venue.id, editing, fields),
    onSuccess: () => {
      setEditing(null);
      setFields(blank());
      setPage(1);
      void queryClient.invalidateQueries({ queryKey: managerPrefix });
      void queryClient.invalidateQueries({ queryKey: ["public-announcements", venue.slug] });
    },
  });
  const field = (name, value) => setFields((previous) => ({ ...previous, [name]: value }));
  const dateError = fields.ends_on < fields.starts_on;
  const choose = (item) => {
    save.reset();
    setEditing(item?.id ?? null);
    const { title, body, starts_on, ends_on, is_published } = item || blank();
    setFields({ title, body, starts_on, ends_on, is_published });
  };

  return <>
    <form className="dashboard-card venue-form" onSubmit={(event) => {
      event.preventDefault();
      if (!dateError && !save.isPending) save.mutate();
    }}>
      <h3>{editing ? "ویرایش اعلامیه" : "اعلامیهٔ تازه"}</h3>
      <label>عنوان<input required maxLength={120} value={fields.title} onChange={(event) => field("title", event.target.value)} /></label>
      <label>متن اعلامیه<textarea required rows={4} maxLength={1200} value={fields.body} onChange={(event) => field("body", event.target.value)} /></label>
      <div className="form-grid">
        <SolarDateInput label="روز آغاز" value={fields.starts_on} onChange={(value) => field("starts_on", value)} />
        <SolarDateInput label="آخرین روز نمایش" value={fields.ends_on} onChange={(value) => field("ends_on", value)} />
      </div>
      <label className="checkbox-label"><input type="checkbox" checked={fields.is_published} onChange={(event) => field("is_published", event.target.checked)} /> در صفحهٔ عمومی سالن نشان بده</label>
      <p className="muted">فقط در بازهٔ تعیین‌شده به وقت کابل، شامل روز پایان، نمایش داده می‌شود.</p>
      {dateError && <p role="alert" className="form-error">روز پایان نباید پیش از روز آغاز باشد.</p>}
      <Notice error={save.error} success={save.isSuccess ? "اعلامیه ذخیره شد." : null} />
      <div className="dashboard-actions">
        <button type="submit" className="button button-primary" disabled={dateError || save.isPending}>ذخیرهٔ اعلامیه</button>
        {editing && <button type="button" className="button button-outline" disabled={save.isPending} onClick={() => choose(null)}>انصراف از ویرایش</button>}
      </div>
    </form>
    <section className="dashboard-card" aria-label="فهرست اعلامیه‌ها">
      <h3>فهرست اعلامیه‌ها</h3>
      {list.isPending && <p role="status">در حال دریافت…</p>}
      <Notice error={list.error} />
      {list.isSuccess && !list.data.results.length && <p>هنوز اعلامیه‌ای نیست.</p>}
      <div className="court-list">
        {list.data?.results.map((item) => <article className="court-card announcement-copy" key={item.id}>
          <div><h4>{item.title}</h4><p>{item.body}</p>
            <small><Status item={item} /> · {solarLabel(item.starts_on)} تا {solarLabel(item.ends_on)}</small></div>
          <button type="button" className="button button-outline" disabled={save.isPending} onClick={() => choose(item)} aria-label={`ویرایش: ${item.title}`}>ویرایش</button>
        </article>)}
      </div>
      <AnnouncementPages data={list.data} page={page} setPage={setPage} busy={list.isFetching} />
    </section>
  </>;
}

export default function AnnouncementsPage() {
  const { user } = useAuth();
  const scope = useVenueScope();
  const venues = scope.venues.filter((item) => item.access?.announcement);
  const venue = venues.find((item) => item.id === scope.venue?.id) ?? venues[0];
  return <div dir="rtl">
    <ScopeHeader scope={{ ...scope, venues, venue }} title="اعلامیه‌های سالن" subtitle="اعلامیهٔ عمومی سالن را بسازید، زمان‌بندی کنید یا پنهان کنید." />
    {scope.isLoading ? <p role="status">در حال دریافت سالن‌ها…</p> : venue
      ? <AnnouncementEditor key={`${user?.id}:${venue.id}`} venue={venue} userId={user?.id} />
      : <p>سالنی با اجازهٔ مدیریت اعلامیه در دسترس نیست.</p>}
  </div>;
}
