import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { announcementService } from "../services/announcementService";

export function AnnouncementPages({ data, page, setPage, busy }) {
  if (page === 1 && !data?.next) return null;
  return <nav className="dashboard-actions" aria-label="صفحه‌های اعلامیه">
    <button type="button" className="button button-outline" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>قبلی</button>
    <span>صفحهٔ {page.toLocaleString("fa-AF")}</span>
    <button type="button" className="button button-outline" disabled={busy || !data?.next} onClick={() => setPage(page + 1)}>بعدی</button>
  </nav>;
}

export default function VenueAnnouncementList({ slug }) {
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["public-announcements", slug, page],
    queryFn: () => announcementService.publicList(slug, page),
    staleTime: 0,
    networkMode: "always",
    retry: false,
    refetchOnReconnect: "always",
  });
  const rows = query.isError ? [] : query.data?.results || [];
  if (query.isSuccess && !rows.length && page === 1) return null;
  return (
    <section className="detail-section" aria-labelledby="venue-announcements-heading" dir="rtl">
      <h2 id="venue-announcements-heading">اعلامیه‌های سالن</h2>
      {query.isFetching && !rows.length && <p role="status">در حال دریافت اعلامیه‌ها…</p>}
      {query.isError && <div role="alert">
        <p>اعلامیه‌ها بارگیری نشدند.</p>
        <button type="button" className="button button-outline" onClick={() => void query.refetch()}>تلاش دوباره</button>
      </div>}
      <div className="court-list">
        {rows.map((item) => (
          <article className="court-card announcement-copy" key={item.id}>
            <div><h3>{item.title}</h3><p>{item.body}</p></div>
          </article>
        ))}
      </div>
      <AnnouncementPages data={query.data} page={page} setPage={setPage} busy={query.isFetching} />
    </section>
  );
}
