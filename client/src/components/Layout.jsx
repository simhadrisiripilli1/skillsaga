import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useMatch, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/index.js';
import { THEME_LIST, getTheme } from '../theme/themes.js';
import { BrandLogo } from './BrandLogo.jsx';
import { Button, useToast } from './ui/index.js';

export function Layout({ children }) {
  const {
    isAuthenticated,
    user,
    genre,
    language,
    theme,
    setActiveGenre,
    setActiveLanguage,
    updatePreferences,
    logout,
  } = useAuth();
  const t = useT();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [courseTitle, setCourseTitle] = useState('');
  const userMenuRef = useRef(null);

  const courseMatch = useMatch('/courses/:courseId/*');
  const activeCourseId = courseMatch?.params?.courseId || null;

  useEffect(() => {
    if (!isAuthenticated || !activeCourseId) {
      setCourseTitle('');
      return;
    }
    let alive = true;
    api
      .get(`/courses/${activeCourseId}`)
      .then((res) => {
        if (alive) setCourseTitle(res.data?.course?.title || '');
      })
      .catch(() => {
        if (alive) setCourseTitle('');
      });
    return () => {
      alive = false;
    };
  }, [isAuthenticated, activeCourseId]);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDocClick = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [userMenuOpen]);

  function handleLogout() {
    logout();
    setUserMenuOpen(false);
    setMenuOpen(false);
    navigate('/');
  }

  async function handleGenreChange(e) {
    const next = e.target.value;
    setActiveGenre(next);
    if (isAuthenticated) {
      try {
        await updatePreferences({ genre: next });
        showToast(`World switched to ${getTheme(next).shortLabel}`, 'success', 2000);
      } catch {
        // Already surfaced globally or kept locally.
      }
    }
  }

  async function handleLanguageToggle() {
    const next = language === 'en' ? 'te' : 'en';
    setActiveLanguage(next);
    if (isAuthenticated) {
      try {
        await updatePreferences({ language: next });
        showToast(`Language: ${next === 'te' ? 'తెలుగు' : 'English'}`, 'success', 2000);
      } catch {
        // Already surfaced globally or kept locally.
      }
    }
  }

  const linkClass = ({ isActive }) =>
    `px-2.5 py-1.5 text-sm font-bold transition-colors whitespace-nowrap ${
      isActive ? 'underline decoration-2 underline-offset-4' : 'opacity-80 hover:opacity-100'
    }`;

  const initials = (user?.name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 ss-btn-primary px-4 py-2"
      >
        Skip to content
      </a>

      <header
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface) 90%, transparent)',
          borderBottom: 'var(--border-width) solid var(--border)',
        }}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: logo + active course breadcrumb */}
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to={isAuthenticated ? '/dashboard' : '/'}
              className="flex items-center gap-2 font-extrabold text-lg sm:text-xl tracking-tight shrink-0"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <BrandLogo size={32} />
              <span>{t('appName')}</span>
            </Link>

            {isAuthenticated && activeCourseId && courseTitle && (
              <Link
                to={`/courses/${activeCourseId}`}
                className="hidden lg:inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full max-w-[200px] truncate"
                style={{
                  backgroundColor: 'var(--surface-alt)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border)',
                }}
                title={courseTitle}
              >
                <span aria-hidden="true">/</span>
                <span className="truncate">{courseTitle}</span>
              </Link>
            )}
          </div>

          {/* Right: switchers + nav + user menu (desktop) */}
          <div className="hidden sm:flex items-center gap-2">
            {/* Compact genre selector */}
            <label htmlFor="nav-genre-select" className="sr-only">
              Story world theme
            </label>
            <select
              id="nav-genre-select"
              value={genre}
              onChange={handleGenreChange}
              className="ss-input px-2.5 py-1 text-xs font-bold cursor-pointer"
              aria-label="Choose story world theme"
            >
              {THEME_LIST.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.icons.brand} {item.shortLabel}
                </option>
              ))}
            </select>

            {/* Compact language toggle */}
            <button
              type="button"
              onClick={handleLanguageToggle}
              className="ss-btn ss-btn-secondary px-2.5 py-1 text-xs whitespace-nowrap"
              aria-label={`Switch language to ${language === 'en' ? 'Telugu' : 'English'}`}
              title={`Switch to ${language === 'en' ? 'Telugu' : 'English'}`}
            >
              {language === 'en' ? 'EN · తె' : 'తె · EN'}
            </button>

            {isAuthenticated ? (
              <>
                <nav aria-label="Primary" className="flex items-center gap-1 ml-1">
                  <NavLink to="/dashboard" className={linkClass}>
                    {t('navDashboard')}
                  </NavLink>
                  <NavLink to="/library" className={linkClass}>
                    Library
                  </NavLink>
                  <NavLink to="/onboarding" className={linkClass}>
                    {t('navNewSkill')}
                  </NavLink>
                </nav>

                {/* User menu dropdown */}
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setUserMenuOpen((o) => !o)}
                    aria-haspopup="menu"
                    aria-expanded={userMenuOpen}
                    aria-label="Open account menu"
                    className="w-9 h-9 rounded-full font-extrabold text-xs flex items-center justify-center cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      border: 'var(--border-width) solid var(--border)',
                      fontFamily: 'var(--font-display)',
                    }}
                  >
                    {initials}
                  </button>

                  {userMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Account menu"
                      className="absolute right-0 mt-2 w-48 py-2 z-40"
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: 'var(--border-width) solid var(--border)',
                        borderRadius: 'var(--radius-input)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                    >
                      <div
                        className="px-3.5 py-2 border-b mb-1"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <p className="text-xs font-extrabold truncate">{user?.name}</p>
                        <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {user?.email}
                        </p>
                      </div>
                      <Link
                        role="menuitem"
                        to="/settings"
                        onClick={() => setUserMenuOpen(false)}
                        className="block px-3.5 py-2 text-sm font-semibold hover:underline"
                      >
                        {t('navSettings')}
                      </Link>
                      <button
                        role="menuitem"
                        type="button"
                        onClick={handleLogout}
                        className="w-full text-left px-3.5 py-2 text-sm font-semibold cursor-pointer hover:underline"
                        style={{ color: 'var(--danger)' }}
                      >
                        {t('navLogout')}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <nav aria-label="Primary" className="flex items-center gap-1.5">
                <NavLink to="/login">
                  <Button variant="ghost" size="sm">
                    {t('navLogin')}
                  </Button>
                </NavLink>
                <NavLink to="/register">
                  <Button size="sm">{t('navRegister')}</Button>
                </NavLink>
              </nav>
            )}
          </div>

          {/* Mobile menu toggle */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={handleLanguageToggle}
              className="ss-btn ss-btn-secondary px-2 py-1 text-[11px]"
              aria-label={`Switch language to ${language === 'en' ? 'Telugu' : 'English'}`}
            >
              {language === 'en' ? 'తె' : 'EN'}
            </button>
            <button
              type="button"
              className="ss-btn ss-btn-secondary px-2.5 py-1 text-sm"
              aria-expanded={menuOpen}
              aria-label="Toggle navigation menu"
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? '✕' : '☰'}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {menuOpen && (
          <nav
            aria-label="Mobile"
            className="sm:hidden px-4 pb-4 pt-3 flex flex-col gap-3"
            style={{ borderTop: 'var(--border-width) solid var(--border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="mobile-genre-select" className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                World
              </label>
              <select
                id="mobile-genre-select"
                value={genre}
                onChange={handleGenreChange}
                className="ss-input px-2.5 py-1.5 text-xs font-bold flex-1"
              >
                {THEME_LIST.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.icons.brand} {item.label}
                  </option>
                ))}
              </select>
            </div>

            {isAuthenticated ? (
              <div className="flex flex-col gap-1.5">
                {activeCourseId && courseTitle && (
                  <Link
                    to={`/courses/${activeCourseId}`}
                    onClick={() => setMenuOpen(false)}
                    className="px-2.5 py-1.5 text-xs font-bold rounded-lg truncate"
                    style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--text-muted)' }}
                  >
                    Course: {courseTitle}
                  </Link>
                )}
                <NavLink to="/dashboard" onClick={() => setMenuOpen(false)} className={linkClass}>
                  {t('navDashboard')}
                </NavLink>
                <NavLink to="/library" onClick={() => setMenuOpen(false)} className={linkClass}>
                  Library
                </NavLink>
                <NavLink to="/onboarding" onClick={() => setMenuOpen(false)} className={linkClass}>
                  {t('navNewSkill')}
                </NavLink>
                <NavLink to="/settings" onClick={() => setMenuOpen(false)} className={linkClass}>
                  {t('navSettings')}
                </NavLink>
                <Button variant="secondary" size="sm" onClick={handleLogout} className="w-full mt-1">
                  {t('navLogout')}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <NavLink to="/login" onClick={() => setMenuOpen(false)}>
                  <Button variant="secondary" size="sm" className="w-full">
                    {t('navLogin')}
                  </Button>
                </NavLink>
                <NavLink to="/register" onClick={() => setMenuOpen(false)}>
                  <Button size="sm" className="w-full">
                    {t('navRegister')}
                  </Button>
                </NavLink>
              </div>
            )}
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {children}
      </main>

      <footer
        className="mt-10 py-7 px-4 sm:px-6"
        style={{
          borderTop: 'var(--border-width) solid var(--border)',
          backgroundColor: 'color-mix(in srgb, var(--surface) 75%, transparent)',
        }}
      >
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2 font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            <BrandLogo size={24} />
            <span>{t('appName')}</span>
            <span className="font-normal opacity-75 text-xs sm:text-sm">· {t('tagline')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            <Link to="/" className="hover:underline">Home</Link>
            <Link to="/login" className="hover:underline">{t('navLogin')}</Link>
            <Link to="/register" className="hover:underline">{t('navRegister')}</Link>
            <span>English · తెలుగు</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
