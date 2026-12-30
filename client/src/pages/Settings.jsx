import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../lib/api.js';
import { SUPPORTED_LANGUAGES, useT } from '../i18n/index.js';
import { THEME_LIST } from '../theme/themes.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function Settings() {
  const {
    user,
    genre,
    language,
    updatePreferences,
    setActiveGenre,
    setActiveLanguage,
    logout,
  } = useAuth();
  const t = useT();
  const navigate = useNavigate();

  const [selectedGenre, setSelectedGenre] = useState(genre);
  const [selectedLang, setSelectedLang] = useState(language);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      await updatePreferences({ genre: selectedGenre, language: selectedLang });
      setActiveGenre(selectedGenre);
      setActiveLanguage(selectedLang);
      setSaved(true);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save preferences.'));
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold">{t('settingsTitle')}</h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Signed in as <strong>{user?.name}</strong> ({user?.email})
        </p>
      </div>

      <ErrorBanner message={error} />

      {saved && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl border text-sm font-semibold"
          style={{
            backgroundColor: 'var(--success-bg)',
            color: 'var(--success)',
            borderColor: 'currentColor',
          }}
        >
          {t('savedMessage')}
        </div>
      )}

      <form onSubmit={handleSave} className="ss-card p-6 space-y-6">
        <div className="space-y-3">
          <h2 className="text-lg font-bold">{t('pickGenre')}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {THEME_LIST.map((item) => {
              const active = selectedGenre === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedGenre(item.id);
                    setActiveGenre(item.id);
                    setSaved(false);
                  }}
                  aria-pressed={active}
                  className="p-4 rounded-xl border-2 text-left cursor-pointer"
                  style={{
                    background: item.previewBg,
                    color: item.previewText,
                    borderColor: active ? 'var(--primary)' : 'rgba(0,0,0,0.2)',
                    boxShadow: active ? '0 0 0 3px var(--primary)' : 'none',
                  }}
                >
                  <div className="text-2xl mb-1" aria-hidden="true">
                    {item.icons.brand}
                  </div>
                  <div className="font-bold text-sm">{item.label}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-lg font-bold">{t('pickLanguage')}</h2>
          <div className="flex flex-wrap gap-3">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = selectedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => {
                    setSelectedLang(lang.id);
                    setActiveLanguage(lang.id);
                    setSaved(false);
                  }}
                  aria-pressed={active}
                  className={
                    active
                      ? 'ss-btn-primary px-5 py-2 text-sm cursor-pointer'
                      : 'ss-btn-secondary px-5 py-2 text-sm cursor-pointer'
                  }
                >
                  {lang.native} ({lang.label})
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={handleLogout}
            className="ss-btn-secondary px-4 py-2 text-sm cursor-pointer"
            style={{ color: 'var(--danger)' }}
          >
            {t('navLogout')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="ss-btn-primary px-6 py-2.5 text-sm cursor-pointer"
          >
            {saving ? 'Saving…' : t('savePreferences')}
          </button>
        </div>
      </form>
    </div>
  );
}
