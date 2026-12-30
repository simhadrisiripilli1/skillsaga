const TONE_MAP = {
  neutral: { bg: 'var(--surface-alt)', fg: 'var(--text-muted)', border: 'var(--border)' },
  accent: { bg: 'var(--accent-soft)', fg: 'var(--accent)', border: 'var(--accent)' },
  primary: { bg: 'var(--primary)', fg: 'var(--primary-text)', border: 'var(--border)' },
  success: { bg: 'var(--success-bg)', fg: 'var(--success)', border: 'var(--success)' },
  warning: { bg: 'var(--warning-bg)', fg: 'var(--warning)', border: 'var(--warning)' },
  danger: { bg: 'var(--danger-bg)', fg: 'var(--danger)', border: 'var(--danger)' },
};

export function Badge({ tone = 'neutral', icon, children, className = '' }) {
  const palette = TONE_MAP[tone] || TONE_MAP.neutral;
  return (
    <span
      className={`ss-eyebrow inline-flex items-center gap-1.5 px-3 py-1 font-bold border ${className}`}
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
        borderColor: palette.border,
        borderRadius: 'var(--radius-badge)',
        letterSpacing: 'var(--tracking-label)',
      }}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}
