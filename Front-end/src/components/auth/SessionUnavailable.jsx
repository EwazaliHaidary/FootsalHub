import AndroidServerButton from "../../mobile/AndroidServerButton";

export default function SessionUnavailable({ retry, showServerButton = false }) {
  return <div className="route-loading">
    <div className="session-unavailable" dir="rtl">
      <div role="alert">
        <h1>بازیابی نشست ممکن نشد</h1>
        <p>اتصال به سرور را بررسی کنید و دوباره تلاش کنید.</p>
      </div>
      <button className="button button-primary" type="button" onClick={retry}>تلاش دوباره</button>
      {showServerButton && <AndroidServerButton />}
    </div>
  </div>;
}
