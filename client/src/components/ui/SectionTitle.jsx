export function SectionTitle({ eyebrow, title, subtitle, align = 'left', className = '' }) {
  const alignClass = align === 'center' ? 'text-center mx-auto' : 'text-left';
  return (
    <div className={`max-w-2xl space-y-2.5 ${alignClass} ${className}`}>
      {eyebrow && (
        <p
          className="ss-eyebrow font-extrabold"
          style={{ color: 'var(--accent)', letterSpacing: 'var(--tracking-label)' }}
        >
          {eyebrow}
        </p>
      )}
      <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">{title}</h2>
      {subtitle && (
        <p className="text-base sm:text-lg" style={{ color: 'var(--text-muted)' }}>
          {subtitle}
        </p>
      )}
    </div>
  );
}
