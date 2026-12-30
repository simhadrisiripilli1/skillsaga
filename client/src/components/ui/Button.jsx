export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}) {
  const variantClass =
    variant === 'secondary'
      ? 'ss-btn-secondary'
      : variant === 'ghost'
      ? 'ss-btn-ghost'
      : 'ss-btn-primary';

  const sizeClass =
    size === 'lg'
      ? 'px-6 py-3 text-base'
      : size === 'sm'
      ? 'px-3.5 py-1.5 text-xs'
      : 'px-5 py-2.5 text-sm';

  return (
    <button
      type={type}
      className={`ss-btn ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
