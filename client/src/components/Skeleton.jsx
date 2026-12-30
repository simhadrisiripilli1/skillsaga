export function Skeleton({ className = '', height = '1rem', width = '100%' }) {
  return (
    <div
      className={`ss-skeleton rounded-lg ${className}`}
      style={{ height, width }}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton({ label = 'Loading…' }) {
  return (
    <div className="space-y-5" role="status" aria-live="polite" aria-label={label}>
      <Skeleton height="2.25rem" width="14rem" />
      <div className="ss-card p-6 space-y-3">
        <Skeleton height="1rem" width="75%" />
        <Skeleton height="1rem" width="52%" />
        <Skeleton height="6rem" width="100%" />
      </div>
      <div className="ss-card p-6 space-y-3">
        <Skeleton height="1rem" width="66%" />
        <Skeleton height="1rem" width="38%" />
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
}
