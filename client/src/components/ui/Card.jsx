import { useCallback } from 'react';

export function Card({
  interactive = false,
  className = '',
  children,
  style,
  onMouseMove,
  ...props
}) {
  // Feeds cursor coordinates to the Web Series hover spotlight radial gradient.
  const handleMove = useCallback(
    (e) => {
      if (interactive) {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        e.currentTarget.style.setProperty('--spot-x', `${x}%`);
        e.currentTarget.style.setProperty('--spot-y', `${y}%`);
      }
      if (onMouseMove) onMouseMove(e);
    },
    [interactive, onMouseMove]
  );

  return (
    <div
      onMouseMove={handleMove}
      className={`ss-card ${interactive ? 'ss-card-interactive' : ''} ${className}`}
      style={{ padding: 'var(--space-card)', ...style }}
      {...props}
    >
      {children}
    </div>
  );
}
