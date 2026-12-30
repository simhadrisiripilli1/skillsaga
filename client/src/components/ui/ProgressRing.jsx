export function ProgressRing({
  value = 0,
  size = 64,
  strokeWidth = 6,
  label,
  animated = false,
  className = '',
}) {
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || `${Math.round(clamped)}% progress`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--surface-alt)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={animated ? 'ss-stage-ring' : ''}
          style={{ transition: 'stroke-dashoffset 400ms var(--ease)' }}
        />
      </svg>
      <span
        className="absolute text-xs font-extrabold"
        style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
      >
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}
