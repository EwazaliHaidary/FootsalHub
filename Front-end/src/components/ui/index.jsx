import { AlertCircle, ArrowUpRight, X } from "lucide-react";

export function BrandMark({ compact = false }) {
  return (
    <div className="brand-mark" aria-label="FutsalHub">
      <span className="brand-orb">
        <span />
      </span>
      {!compact && (
        <span>
          Futsal<span>Hub</span>
        </span>
      )}
    </div>
  );
}

export function StatusPill({ status, children }) {
  const label = children || status;
  return <span className={`status-pill status-${status}`}>{label}</span>;
}

export function SectionHeading({ eyebrow, title, copy, action }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {copy && <p>{copy}</p>}
      </div>
      {action}
    </div>
  );
}

export function MetricCard({ label, value, trend, tone = "emerald" }) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>
        <ArrowUpRight size={14} /> {trend}
      </small>
    </article>
  );
}

export function EmptyState({ title, copy }) {
  return (
    <div className="empty-state">
      <AlertCircle size={24} />
      <div>
        <strong>{title}</strong>
        <p>{copy}</p>
      </div>
    </div>
  );
}

export function Modal({ title, children, onClose }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
