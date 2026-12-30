import { useT } from '../i18n/index.js';

export function ErrorBanner({ message, onRetry, safeAlternative }) {
  const t = useT();
  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="rounded-xl p-4 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      style={{
        backgroundColor: 'var(--danger-bg)',
        borderColor: 'var(--danger)',
        color: 'var(--danger)',
      }}
    >
      <div>
        <p className="font-semibold text-sm">{message}</p>
        {safeAlternative && (
          <p className="text-sm mt-1 opacity-90">{safeAlternative}</p>
        )}
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="ss-btn-secondary px-4 py-1.5 text-sm shrink-0 cursor-pointer"
        >
          {t('retryBtn')}
        </button>
      )}
    </div>
  );
}
