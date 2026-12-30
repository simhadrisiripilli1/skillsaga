export function Avatar({ character, size = 'md', emoji }) {
  const name = character?.name || 'Saga Tutor';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const sizeClass =
    size === 'lg'
      ? 'w-14 h-14 text-xl'
      : size === 'sm'
      ? 'w-9 h-9 text-xs'
      : 'w-11 h-11 text-sm';

  return (
    <div
      className={`${sizeClass} shrink-0 rounded-full flex items-center justify-center font-extrabold`}
      style={{
        backgroundColor: 'var(--accent-soft)',
        color: 'var(--accent)',
        border: 'var(--border-width) solid var(--border)',
        fontFamily: 'var(--font-display)',
        boxShadow: 'var(--shadow-btn)',
      }}
      title={character?.look ? `${name}: ${character.look}` : name}
      aria-hidden="true"
    >
      {emoji || initials || 'S'}
    </div>
  );
}
