import { Link } from "react-router-dom";
import { EmptyState } from "./ui";

export default function VenueLoadError({ error, retry }) {
  const missing = error?.response?.status === 404;
  return (
    <div className="page-shell">
      <div role="alert">
        <EmptyState
          title={missing ? "سالن پیدا نشد" : "معلومات سالن دریافت نشد"}
          copy={missing ? "این سالن در فهرست سالن‌های فعال نیست." : "اتصال خود را بررسی کنید و دوباره تلاش کنید."}
        />
      </div>
      {missing ? (
        <Link className="button button-outline" to="/venues">بازگشت به سالن‌ها</Link>
      ) : (
        <button className="button button-outline" type="button" onClick={() => void retry()}>
          تلاش دوباره
        </button>
      )}
    </div>
  );
}
