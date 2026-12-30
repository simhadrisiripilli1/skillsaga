import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/index.js';

export function StatusBadge({ status }) {
  const { theme } = useAuth();
  const t = useT();

  const styles = {
    mastered: { bg: 'var(--success-bg)', fg: 'var(--success)', icon: theme.icons.mastered },
    completed: { bg: 'var(--success-bg)', fg: 'var(--success)', icon: theme.icons.mastered },
    learning: { bg: 'var(--accent-soft)', fg: 'var(--accent)', icon: theme.icons.learning },
    active: { bg: 'var(--accent-soft)', fg: 'var(--accent)', icon: theme.icons.learning },
    weak: { bg: 'var(--danger-bg)', fg: 'var(--danger)', icon: theme.icons.weak },
    not_started: { bg: 'var(--surface-alt)', fg: 'var(--text-muted)', icon: theme.icons.notStarted },
    draft: { bg: 'var(--warning-bg)', fg: 'var(--warning)', icon: theme.icons.warning },
  };

  const s = styles[status] || styles.not_started;

  return (
    <span
      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold"
      style={{ backgroundColor: s.bg, color: s.fg }}
    >
      <span aria-hidden="true">{s.icon}</span>
      <span>{t(`status_${status}`)}</span>
    </span>
  );
}
