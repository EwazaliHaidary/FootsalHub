export function BookingPagination({ data, page, onPage, busy }) {
  return (
    <nav className="row-actions" aria-label="Booking pages">
      <button type="button" disabled={busy || page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span aria-live="polite">
        Page {page}{data ? ` · ${data.count} bookings` : ""}
      </span>
      <button type="button" disabled={busy || !data?.next} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}
