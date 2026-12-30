import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onApiError } from '../../lib/api.js';

const ToastContext = createContext(null);

export function Toast({ message, tone = 'info', onClose }) {
  if (!message) return null;

  const palette =
    tone === 'success'
      ? { bg: 'var(--success-bg)', fg: 'var(--success)', border: 'var(--success)', icon: '✓' }
      : tone === 'error'
      ? { bg: 'var(--danger-bg)', fg: 'var(--danger)', border: 'var(--danger)', icon: '!' }
      : tone === 'warning'
      ? { bg: 'var(--warning-bg)', fg: 'var(--warning)', border: 'var(--warning)', icon: '⚠' }
      : { bg: 'var(--surface)', fg: 'var(--text)', border: 'var(--accent)', icon: '✦' };

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 px-4 py-3 text-sm font-semibold"
      style={{
        backgroundColor: palette.bg,
        color: palette.fg,
        border: `var(--border-width) solid ${palette.border}`,
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <span aria-hidden="true" className="text-base font-extrabold">
        {palette.icon}
      </span>
      <span className="flex-1">{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="opacity-70 hover:opacity-100 px-1 cursor-pointer font-bold"
        >
          ✕
        </button>
      )}
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message, tone = 'info', durationMs = 3600) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => {
        // Deduplicate identical messages already on screen.
        if (prev.some((item) => item.message === message)) return prev;
        return [...prev.slice(-3), { id, message, tone }];
      });
      if (durationMs > 0) {
        setTimeout(() => dismiss(id), durationMs);
      }
      return id;
    },
    [dismiss]
  );

  // Automatically surface unexpected API/offline errors as global toasts.
  useEffect(() => onApiError((msg) => showToast(msg, 'error', 5000)), [showToast]);

  return (
    <ToastContext.Provider value={{ showToast, dismiss }}>
      {children}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
          aria-label="Notifications"
        >
          {toasts.map((t) => (
            <Toast
              key={t.id}
              message={t.message}
              tone={t.tone}
              onClose={() => dismiss(t.id)}
            />
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { showToast: () => {}, dismiss: () => {} };
  }
  return ctx;
}
