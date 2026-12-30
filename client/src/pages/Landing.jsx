import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/index.js';
import { THEME_LIST } from '../theme/themes.js';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ProgressRing,
  SectionTitle,
} from '../components/ui/index.js';

function StepIcon({ kind }) {
  const common = {
    width: 40,
    height: 40,
    viewBox: '0 0 40 40',
    fill: 'none',
    'aria-hidden': 'true',
  };

  if (kind === 'describe') {
    return (
      <svg {...common}>
        <rect x="5" y="7" width="30" height="22" rx="6" fill="var(--accent-soft)" stroke="var(--border)" strokeWidth="2" />
        <path d="M12 15h16M12 21h10" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M14 29l-4 6 8-6" fill="var(--accent-soft)" stroke="var(--border)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === 'world') {
    return (
      <svg {...common}>
        <circle cx="20" cy="20" r="14" fill="var(--accent-soft)" stroke="var(--border)" strokeWidth="2" />
        <path d="M8 20h24M20 6c4 4 6 9 6 14s-2 10-6 14M20 6c-4 4-6 9-6 14s2 10 6 14" stroke="var(--accent)" strokeWidth="2" />
        <circle cx="28" cy="11" r="4" fill="var(--primary)" stroke="var(--border)" strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === 'tutor') {
    return (
      <svg {...common}>
        <circle cx="20" cy="15" r="7" fill="var(--accent-soft)" stroke="var(--border)" strokeWidth="2" />
        <path d="M9 33c1.5-6 5.8-9 11-9s9.5 3 11 9" fill="var(--primary)" fillOpacity="0.22" stroke="var(--border)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="17.5" cy="14.5" r="1.3" fill="var(--text)" />
        <circle cx="22.5" cy="14.5" r="1.3" fill="var(--text)" />
        <path d="M17.5 18.2c1.2 1.1 3.8 1.1 5 0" stroke="var(--text)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M8 28l7-7 6 5 11-12" stroke="var(--primary)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 14h6v6" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="15" cy="21" r="3" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
      <circle cx="21" cy="26" r="3" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
    </svg>
  );
}

function LiveStoryPreview({ theme }) {
  return (
    <div
      className="relative"
      aria-label="Animated preview showing a learner request becoming a lesson plan and tutor greeting"
    >
      {/* Decorative sticker / glow accent */}
      <div
        aria-hidden="true"
        className="ss-float-sticker absolute -top-4 -right-3 z-10 hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold"
        style={{
          backgroundColor: 'var(--highlight)',
          color: theme.id === 'cartoon' ? '#1e1b2e' : '#ffffff',
          border: 'var(--border-width) solid var(--border)',
          borderRadius: 'var(--radius-badge)',
          boxShadow: 'var(--shadow-btn)',
        }}
      >
        <span>{theme.icons.brand}</span>
        <span>{theme.badgeLabel}</span>
      </div>

      <Card className="space-y-4 overflow-hidden">
        {/* Window top bar */}
        <div
          className="flex items-center justify-between pb-3 border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--primary)' }} />
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: 'var(--surface-alt)', border: '1px solid var(--border)' }} />
          </div>
          <span
            className="ss-eyebrow font-bold"
            style={{ color: 'var(--text-muted)', letterSpacing: 'var(--tracking-label)' }}
          >
            {theme.id === 'web_series' ? 'SCENE 01 · LIVE PREVIEW' : `${theme.shortLabel} preview`}
          </span>
        </div>

        {/* Step 1: Typed learner request */}
        <div
          className="p-3.5 rounded-xl border"
          style={{
            backgroundColor: 'var(--surface-alt)',
            borderColor: 'var(--border)',
            borderRadius: 'var(--radius-input)',
          }}
        >
          <p className="ss-eyebrow font-bold mb-1" style={{ color: 'var(--text-muted)' }}>
            You ask
          </p>
          <div
            className="text-sm sm:text-base font-bold overflow-hidden"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--text)' }}
          >
            <span className="ss-typing-line">Teach me Python loops in 1 week</span>
          </div>
        </div>

        {/* Step 2: Plan card sliding in */}
        <div
          className="ss-stage-plan p-4 rounded-xl border flex items-center gap-3.5"
          style={{
            backgroundColor: 'var(--surface-elevated)',
            borderColor: 'var(--border)',
            borderRadius: 'var(--radius-input)',
          }}
        >
          <ProgressRing value={66} size={52} strokeWidth={5} label="66%" animated />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="ss-eyebrow font-extrabold"
                style={{ color: 'var(--primary)', letterSpacing: 'var(--tracking-label)' }}
              >
                {theme.words.chapter} 1 · {theme.words.topic} 1
              </span>
            </div>
            <p className="font-bold text-sm sm:text-base truncate">
              For-Loops &amp; Range Basics
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Quiz check · Honest 7-day plan · Adaptive difficulty
            </p>
          </div>
        </div>

        {/* Step 3: Tutor speech bubble */}
        <div className="ss-stage-tutor flex items-end gap-3">
          <Avatar
            character={{ name: theme.words.previewTutor }}
            size="md"
            emoji={theme.id === 'cartoon' ? '🤖' : theme.id === 'web_series' ? '🎭' : '📘'}
          />
          <div
            className="relative flex-1 p-3.5 text-sm leading-snug"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--text)',
              border: 'var(--border-width) solid var(--border)',
              borderRadius: 'var(--radius-input)',
            }}
          >
            <p className="ss-eyebrow font-extrabold mb-0.5" style={{ color: 'var(--accent)' }}>
              {theme.words.previewTutor} · {theme.words.tutor}
            </p>
            <p className="font-medium">{theme.words.previewGreeting}</p>
          </div>
        </div>
      </Card>
    </div>
  );
}

const STEPS = [
  {
    kind: 'describe',
    num: '01',
    title: 'Describe it',
    body: 'Type the skill, deadline, daily time, equipment, or allergies in plain words. We ask at most 3 quick follow-ups.',
  },
  {
    kind: 'world',
    num: '02',
    title: 'Pick your world',
    body: 'Choose Cartoon World, Web Series, or Study Mode—and learn in English or Telugu with instant theme switching.',
  },
  {
    kind: 'tutor',
    num: '03',
    title: 'Learn with your tutor',
    body: 'Every topic gets an original character tutor, step-by-step demonstrations, and warnings placed right before risky steps.',
  },
  {
    kind: 'adapt',
    num: '04',
    title: 'Adapt as you go',
    body: 'Practice scales difficulty from easy to hard. Struggles trigger remedial topics and an honest timeline check.',
  },
];

const FEATURES = [
  {
    icon: '🎭',
    title: 'Original character tutors',
    body: 'Every chapter and topic is hosted by a freshly invented mentor matching your chosen mood—never copied franchise characters.',
    span: 'sm:col-span-2 lg:col-span-2',
  },
  {
    icon: '🎯',
    title: 'Adaptive practice',
    body: 'Quiz and hands-on checklist checks scale with your mastery. Answer keys stay on the server and are graded honestly.',
    span: '',
  },
  {
    icon: '🧭',
    title: 'Honest re-planning',
    body: 'If a deadline is tight or two topics feel weak in a row, SkillSaga tells you plainly and inserts focused extra practice.',
    span: '',
  },
  {
    icon: '🛡️',
    title: 'Safety-first lessons',
    body: 'Allergy guards filter plans, equipment limits are respected, risky steps show warnings first, and unsafe requests are refused.',
    span: '',
  },
  {
    icon: '🌐',
    title: 'English and Telugu',
    body: 'Full UI and AI-generated lessons in clear English or Telugu script (తెలుగు), keeping code and technical terms readable.',
    span: '',
  },
];

export function Landing() {
  const { isAuthenticated, genre, setActiveGenre, theme } = useAuth();
  const t = useT();
  const [health, setHealth] = useState({ state: 'checking' });

  useEffect(() => {
    let active = true;
    api
      .get('/health')
      .then((res) => {
        if (!active) return;
        setHealth({ state: res.data?.ok ? 'ok' : 'error' });
      })
      .catch(() => {
        if (active) setHealth({ state: 'error' });
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-section)' }}>
      {/* HERO */}
      <section className="grid gap-10 lg:grid-cols-12 items-center pt-4 sm:pt-8">
        <div className="lg:col-span-6 space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge
              tone={
                health.state === 'ok'
                  ? 'success'
                  : health.state === 'error'
                  ? 'danger'
                  : 'neutral'
              }
              icon={health.state === 'ok' ? '●' : health.state === 'error' ? '▲' : '○'}
            >
              {health.state === 'ok'
                ? t('serverConnected')
                : health.state === 'error'
                ? t('serverOffline')
                : t('serverChecking')}
            </Badge>
          </div>

          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight">
              Learn anything as a story
            </h1>
            <p
              className="text-lg sm:text-xl font-medium max-w-xl"
              style={{ color: 'var(--text-muted)' }}
            >
              {t('tagline')} Turn any goal into a personalised plan, guided by original tutors that adapt when you stumble.
            </p>
          </div>

          {/* Live Hero Genre Switcher */}
          <div className="space-y-2.5">
            <p
              className="ss-eyebrow font-extrabold"
              style={{ color: 'var(--text-muted)', letterSpacing: 'var(--tracking-label)' }}
            >
              Switch world live
            </p>
            <div
              className="inline-flex flex-wrap gap-2 p-1.5"
              style={{
                backgroundColor: 'var(--surface-alt)',
                border: 'var(--border-width) solid var(--border)',
                borderRadius: 'var(--radius-card)',
              }}
              role="group"
              aria-label="Choose story world theme"
            >
              {THEME_LIST.map((item) => {
                const active = genre === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveGenre(item.id)}
                    aria-pressed={active}
                    className="px-3.5 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all"
                    style={{
                      borderRadius: 'var(--radius-btn)',
                      backgroundColor: active ? 'var(--primary)' : 'transparent',
                      color: active ? 'var(--primary-text)' : 'var(--text)',
                      border: active ? 'var(--border-width) solid var(--border)' : 'var(--border-width) solid transparent',
                      boxShadow: active ? 'var(--shadow-btn)' : 'none',
                      fontFamily: 'var(--font-display)',
                    }}
                  >
                    <span aria-hidden="true">{item.icons.brand}</span>
                    <span>{item.shortLabel}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              {theme.description}
            </p>
          </div>

          {/* CTAs */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {isAuthenticated ? (
              <>
                <Link to="/dashboard">
                  <Button size="lg">{t('navDashboard')} →</Button>
                </Link>
                <Link to="/onboarding">
                  <Button variant="secondary" size="lg">
                    {t('startNewSkill')}
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link to="/register">
                  <Button size="lg">{t('navRegister')} →</Button>
                </Link>
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    {t('navLogin')}
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-6">
          <LiveStoryPreview theme={theme} />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="space-y-8" aria-labelledby="how-heading">
        <div id="how-heading">
          <SectionTitle
            eyebrow="How it works"
            title="From one sentence to your own saga"
            subtitle="No clutter, no endless menus—four steps from idea to adaptive practice."
            align="center"
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => (
            <Card key={step.num} interactive className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <StepIcon kind={step.kind} />
                <span
                  className="ss-eyebrow font-extrabold"
                  style={{
                    color: 'var(--text-muted)',
                    letterSpacing: 'var(--tracking-label)',
                    fontFamily: 'var(--font-display)',
                  }}
                >
                  {step.num}
                </span>
              </div>
              <h3 className="text-lg font-bold">{step.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {step.body}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className="space-y-8" aria-labelledby="features-heading">
        <div id="features-heading">
          <SectionTitle
            eyebrow="Built for real learners"
            title="Thoughtful AI, honest feedback"
            subtitle="Everything SkillSaga generates is grounded in safety rules, server-side grading, and real progress tracking."
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => (
            <Card key={feat.title} interactive className={`space-y-2.5 ${feat.span}`}>
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: 'var(--border-width) solid var(--border)',
                }}
                aria-hidden="true"
              >
                {feat.icon}
              </div>
              <h3 className="text-xl font-bold">{feat.title}</h3>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {feat.body}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* FINAL CALL TO ACTION */}
      <section className="pb-4">
        <Card
          className="text-center space-y-5 py-10 px-6 sm:py-12"
          style={{
            background:
              theme.id === 'web_series'
                ? 'linear-gradient(135deg, rgba(225,29,72,0.18) 0%, #0f121d 55%, rgba(251,191,36,0.12) 100%)'
                : theme.id === 'cartoon'
                ? 'linear-gradient(135deg, #fde68a 0%, #fff6e5 52%, #bae6fd 100%)'
                : 'var(--surface-alt)',
          }}
        >
          <Badge tone="primary" icon={theme.icons.brand}>
            {theme.words.chapter} 1 starts now
          </Badge>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight max-w-2xl mx-auto">
            Pick a skill. Step into your world.
          </h2>
          <p className="text-base sm:text-lg max-w-xl mx-auto" style={{ color: 'var(--text-muted)' }}>
            Write one sentence about what you want to learn and watch your {theme.words.chapter.toLowerCase()} map come together.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link to={isAuthenticated ? '/onboarding' : '/register'}>
              <Button size="lg">
                {isAuthenticated ? t('startNewSkill') : 'Start your first saga'} →
              </Button>
            </Link>
            {!isAuthenticated && (
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  {t('navLogin')}
                </Button>
              </Link>
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
