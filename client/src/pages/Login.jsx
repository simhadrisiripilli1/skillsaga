import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../lib/api.js';
import { useT } from '../i18n/index.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function Login() {
  const { login, theme } = useAuth();
  const t = useT();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not log in.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-6">
      <div className="ss-card p-6 sm:p-8 space-y-5">
        <div className="space-y-1">
          <div className="text-3xl" aria-hidden="true">
            {theme.icons.brand}
          </div>
          <h1 className="text-2xl font-bold">{t('loginTitle')}</h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            {t('tagline')}
          </p>
        </div>

        <ErrorBanner message={error} />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="login-email" className="block text-sm font-semibold">
              {t('emailLabel')}
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ss-input w-full px-3.5 py-2.5 text-sm"
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="login-password" className="block text-sm font-semibold">
              {t('passwordLabel')}
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="ss-input w-full px-3.5 py-2.5 text-sm"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="ss-btn-primary w-full py-2.5 text-sm cursor-pointer"
          >
            {submitting ? 'Signing in…' : t('navLogin')}
          </button>
        </form>

        <p className="text-sm text-center" style={{ color: 'var(--text-muted)' }}>
          New to SkillSaga?{' '}
          <Link to="/register" className="font-semibold underline" style={{ color: 'var(--accent)' }}>
            {t('navRegister')}
          </Link>
        </p>
      </div>
    </div>
  );
}
