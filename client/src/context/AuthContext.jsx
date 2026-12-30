import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, TOKEN_KEY, USER_KEY } from '../lib/api.js';
import { applyTheme, getTheme } from '../theme/themes.js';

const AuthContext = createContext(null);

function loadStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => loadStoredUser());
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));
  const [guestGenre, setGuestGenre] = useState(
    () => localStorage.getItem('skillsaga_genre') || 'cartoon'
  );
  const [guestLanguage, setGuestLanguage] = useState(
    () => localStorage.getItem('skillsaga_lang') || 'en'
  );

  const genre = user?.genre || guestGenre;
  const language = user?.language || guestLanguage;
  const theme = getTheme(genre);

  useEffect(() => {
    applyTheme(genre);
  }, [genre]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', language);
  }, [language]);

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    api
      .get('/auth/me')
      .then((res) => {
        if (!active) return;
        setUser(res.data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
      })
      .catch(() => {
        if (!active) return;
        clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, clearSession]);

  const login = useCallback(
    async ({ email, password }) => {
      const res = await api.post('/auth/login', { email, password });
      persistSession(res.data.token, res.data.user);
      return res.data.user;
    },
    [persistSession]
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      const res = await api.post('/auth/register', { name, email, password });
      persistSession(res.data.token, res.data.user);
      return res.data.user;
    },
    [persistSession]
  );

  const updatePreferences = useCallback(
    async (prefs) => {
      const res = await api.patch('/auth/preferences', prefs);
      setUser(res.data.user);
      localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
      if (prefs.genre) {
        setGuestGenre(prefs.genre);
        localStorage.setItem('skillsaga_genre', prefs.genre);
      }
      if (prefs.language) {
        setGuestLanguage(prefs.language);
        localStorage.setItem('skillsaga_lang', prefs.language);
      }
      return res.data.user;
    },
    []
  );

  const setActiveGenre = useCallback((nextGenre) => {
    setGuestGenre(nextGenre);
    localStorage.setItem('skillsaga_genre', nextGenre);
    applyTheme(nextGenre);
    setUser((prev) => (prev ? { ...prev, genre: nextGenre } : prev));
  }, []);

  const setActiveLanguage = useCallback((nextLang) => {
    setGuestLanguage(nextLang);
    localStorage.setItem('skillsaga_lang', nextLang);
    setUser((prev) => (prev ? { ...prev, language: nextLang } : prev));
  }, []);

  const value = {
    token,
    user,
    loading,
    genre,
    language,
    theme,
    isAuthenticated: Boolean(token && user),
    login,
    register,
    logout: clearSession,
    updatePreferences,
    setActiveGenre,
    setActiveLanguage,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
