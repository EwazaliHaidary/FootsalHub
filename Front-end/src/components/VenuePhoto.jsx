import { useState } from "react";

export default function VenuePhoto({ src, name, loading }) {
  return <Photo key={src || ""} src={src} name={name} loading={loading} />;
}

function Photo({ src, name, loading }) {
  const [failed, setFailed] = useState(false);
  return src && !failed
    ? <img src={src} alt={name} loading={loading} onError={() => setFailed(true)} />
    : <div className="venue-image-placeholder">تصویر سالن موجود نیست</div>;
}
