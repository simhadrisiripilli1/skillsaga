import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, getApiErrorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SUPPORTED_LANGUAGES, useT } from '../i18n/index.js';
import { THEME_LIST, getTheme } from '../theme/themes.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import {
  Badge,
  Button,
  Card,
  PageSkeleton,
  ProgressRing,
  useToast,
} from '../components/ui/index.js';

function pickNextBestStep(courses, theme) {
  if (!courses || courses.length === 0) return null;

  // 1. Multiple weak topics in one course -> suggest re-planning first.
  const needsReplanCourse = courses.find((c) => c.weak_topics >= 2);
  if (needsReplanCourse) {
    return {
      tone: 'warning',
      badge: 'Update plan',
      title: `Re-plan “${needsReplanCourse.title}”`,
      reason: `You have ${needsReplanCourse.weak_topics} weak ${theme.words.topicPlural.toLowerCase()} here. Let SkillSaga add focused extra practice and check your timeline.`,
      cta: 'Open map & update plan',
      to: `/courses/${needsReplanCourse.id}`,
      icon: theme.icons.replan,
    };
  }

  // 2. Single weak topic -> direct practice CTA.
  const weakCourse = courses.find((c) => c.weakTopic);
  if (weakCourse) {
    return {
      tone: 'danger',
      badge: 'Weak topic',
      title: `Practise “${weakCourse.weakTopic.title}”`,
      reason: `From ${weakCourse.title}. A quick round will raise your mastery and update your difficulty.`,
      cta: 'Practise now',
      to: `/courses/${weakCourse.id}/topics/${weakCourse.weakTopic.id}/practice`,
      icon: theme.icons.weak,
    };
  }

  // 3. Continue the next unfinished topic.
  const activeCourse = courses.find((c) => c.nextTopic);
  if (activeCourse) {
    return {
      tone: 'accent',
      badge: `Next ${theme.words.topic.toLowerCase()}`,
      title: activeCourse.nextTopic.title,
      reason: `Continue “${activeCourse.title}” right where you left off.`,
      cta: 'Continue lesson',
      to: `/courses/${activeCourse.id}/topics/${activeCourse.nextTopic.id}`,
      icon: theme.icons.lesson,
    };
  }

  // 4. Everything mastered!
  return {
    tone: 'success',
    badge: 'Complete',
    title: 'You finished every active saga!',
    reason: 'Pick a brand-new skill and start your next adventure.',
    cta: 'Start a new skill',
    to: '/onboarding',
    icon: theme.icons.celebrate,
  };
}

function EmptyIllustration({ theme }) {
  return (
    <svg
      width="160"
      height="112"
      viewBox="0 0 160 112"
      fill="none"
      aria-hidden="true"
      className="mx-auto"
    >
      <path
        d="M22 86 C54 86, 52 34, 82 34 C112 34, 108 66, 138 26"
        stroke="var(--accent)"
        strokeWidth="4"
        strokeDasharray="8 7"
        strokeLinecap="round"
      />
      <circle cx="22" cy="86" r="10" fill="var(--primary)" stroke="var(--border)" strokeWidth="2.5" />
      <circle cx="82" cy="34" r="12" fill="var(--surface)" stroke="var(--border)" strokeWidth="2.5" />
      <circle cx="138" cy="26" r="14" fill="var(--accent-soft)" stroke="var(--border)" strokeWidth="2.5" />
      <text x="138" y="31" textAnchor="middle" fontSize="14">
        {theme.icons.brand}
      </text>
      <text x="82" y="39" textAnchor="middle" fontSize="12">
        {theme.icons.topic}
      </text>
    </svg>
  );
}

export function Dashboard() {
  const {
    user,
    genre,
    language,
    theme,
    setActiveGenre,
    setActiveLanguage,
    updatePreferences,
  } = useAuth();
  const t = useT();
  const { showToast } = useToast();

  const [courses, setCourses] = useState([]);
  const [studySummary, setStudySummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [switching, setSwitching] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [coursesRes, studyRes] = await Promise.all([
        api.get('/courses'),
        api.get('/documents/summary/dashboard').catch(() => ({ data: null })),
      ]);
      setCourses(coursesRes.data.courses || []);
      setStudySummary(studyRes.data || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load your courses.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function quickSwitchGenre(nextGenre) {
    if (nextGenre === genre) return;
    setActiveGenre(nextGenre);
    setSwitching(true);
    try {
      await updatePreferences({ genre: nextGenre });
      showToast(`Switched to ${getTheme(nextGenre).label}`, 'success', 2000);
    } catch {
      showToast('Switched locally (could not save right now).', 'warning', 2500);
    } finally {
      setSwitching(false);
    }
  }

  async function quickSwitchLanguage(nextLang) {
    if (nextLang === language) return;
    setActiveLanguage(nextLang);
    setSwitching(true);
    try {
      await updatePreferences({ language: nextLang });
      showToast(`Language set to ${nextLang === 'te' ? 'తెలుగు' : 'English'}`, 'success', 2000);
    } catch {
      showToast('Switched locally (could not save right now).', 'warning', 2500);
    } finally {
      setSwitching(false);
    }
  }

  if (loading) return <PageSkeleton label="Loading your game hub…" />;

  const firstName = user?.name?.split(/\s+/)[0] || 'Learner';
  const nextStep = pickNextBestStep(courses, theme);

  return (
    <div className="space-y-7">
      {/* Greeting header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Badge tone="accent" icon={theme.icons.brand}>
            {theme.shortLabel}
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-bold">
            Hey, {firstName}
          </h1>
          <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
            {theme.words.dashboardGreeting}
          </p>
        </div>

        <Link to="/onboarding">
          <Button size="lg">+ {t('startNewSkill')}</Button>
        </Link>
      </div>

      {/* Quick genre & language switcher row */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        style={{
          backgroundColor: 'var(--surface-alt)',
          border: 'var(--border-width) solid var(--border)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick world switcher">
          <span className="ss-eyebrow font-extrabold mr-1" style={{ color: 'var(--text-muted)' }}>
            World:
          </span>
          {THEME_LIST.map((item) => {
            const active = genre === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={switching}
                onClick={() => quickSwitchGenre(item.id)}
                aria-pressed={active}
                className="px-3 py-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  borderRadius: 'var(--radius-btn)',
                  backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                  color: active ? 'var(--primary-text)' : 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              >
                <span aria-hidden="true">{item.icons.brand}</span>
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick language switcher">
          <span className="ss-eyebrow font-extrabold mr-1" style={{ color: 'var(--text-muted)' }}>
            Lang:
          </span>
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = language === lang.id;
            return (
              <button
                key={lang.id}
                type="button"
                disabled={switching}
                onClick={() => quickSwitchLanguage(lang.id)}
                aria-pressed={active}
                className="px-3 py-1 text-xs font-bold cursor-pointer transition-colors"
                style={{
                  borderRadius: 'var(--radius-btn)',
                  backgroundColor: active ? 'var(--accent)' : 'var(--surface)',
                  color: active ? '#ffffff' : 'var(--text)',
                  border: '1px solid var(--border)',
                }}
              >
                {lang.native}
              </button>
            );
          })}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {/* Next best step card */}
      {nextStep && (
        <Card
          interactive
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            background:
              theme.id === 'web_series'
                ? 'linear-gradient(135deg, rgba(225,29,72,0.16) 0%, #0f121d 60%)'
                : 'var(--surface)',
          }}
        >
          <div className="flex items-start gap-4 min-w-0">
            <div
              className="w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center text-2xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: 'var(--border-width) solid var(--border)',
              }}
              aria-hidden="true"
            >
              {nextStep.icon}
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="ss-eyebrow font-extrabold" style={{ color: 'var(--accent)' }}>
                  Next best step
                </span>
                <Badge tone={nextStep.tone}>{nextStep.badge}</Badge>
              </div>
              <h2 className="text-xl font-bold truncate">{nextStep.title}</h2>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {nextStep.reason}
              </p>
            </div>
          </div>

          <Link to={nextStep.to} className="shrink-0">
            <Button size="lg">{nextStep.cta} →</Button>
          </Link>
        </Card>
      )}

      {/* Empty state */}
      {!error && courses.length === 0 && (
        <Card className="py-12 px-6 text-center space-y-5">
          <EmptyIllustration theme={theme} />
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-2xl font-bold">Your saga map is waiting</h2>
            <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
              {t('emptyCourses')}
            </p>
          </div>
          <Link to="/onboarding">
            <Button size="lg">{t('startNewSkill')} →</Button>
          </Link>
        </Card>
      )}

      {/* Course grid */}
      {courses.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">
            {theme.icons.chapter} Your {theme.words.chapterPlural.toLowerCase()}
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            {courses.map((course) => {
              const cTheme = getTheme(course.genre);
              return (
                <Card key={course.id} interactive className="flex flex-col justify-between gap-5">
                  <div className="flex items-start gap-4">
                    <ProgressRing value={course.completionPercent} size={68} strokeWidth={6} />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge tone="neutral" icon={cTheme.icons.brand}>
                          {cTheme.shortLabel}
                        </Badge>
                        <StatusBadge status={course.status} />
                      </div>
                      <h3 className="text-lg font-bold leading-snug">{course.title}</h3>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {course.mastered_topics}/{course.total_topics} {cTheme.words.topicPlural.toLowerCase()} mastered
                      </p>
                    </div>
                  </div>

                  <div
                    className="p-3 rounded-xl border space-y-1 text-xs sm:text-sm"
                    style={{
                      backgroundColor: 'var(--surface-alt)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <p>
                      <span className="font-bold" style={{ color: 'var(--text-muted)' }}>
                        Next {theme.words.topic.toLowerCase()}:{' '}
                      </span>
                      <strong>
                        {course.nextTopic ? course.nextTopic.title : 'All mastered!'}
                      </strong>
                    </p>
                    {course.weak_topics > 0 && (
                      <p className="font-bold" style={{ color: 'var(--warning)' }}>
                        {theme.icons.weak} {course.weak_topics} weak{' '}
                        {course.weak_topics === 1
                          ? theme.words.topic.toLowerCase()
                          : theme.words.topicPlural.toLowerCase()}{' '}
                        to practise
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <Link to={`/courses/${course.id}`} className="flex-1">
                      <Button className="w-full">Continue →</Button>
                    </Link>
                    <Link to={`/courses/${course.id}/progress`}>
                      <Button variant="secondary">
                        {theme.icons.chart} {t('progressBtn')}
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Study Materials & Quiz Analytics (real database data) */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">📚 Study Library &amp; Analytics</h2>
          <Link to="/library">
            <Button variant="secondary" size="sm">
              Open Library / Upload →
            </Button>
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="space-y-1">
            <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
              Uploaded documents
            </p>
            <p className="text-3xl font-bold">{studySummary?.totalDocuments ?? 0}</p>
          </Card>
          <Card className="space-y-1">
            <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
              Completed quizzes
            </p>
            <p className="text-3xl font-bold">{studySummary?.completedQuizzes ?? 0}</p>
          </Card>
          <Card className="space-y-1">
            <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
              Average quiz score
            </p>
            <p className="text-3xl font-bold">
              {studySummary?.avgQuizScore !== null && studySummary?.avgQuizScore !== undefined
                ? `${studySummary.avgQuizScore}%`
                : '—'}
            </p>
          </Card>
          <Card className="space-y-1">
            <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
              Weak / Strong concepts
            </p>
            <p className="text-3xl font-bold">
              <span style={{ color: 'var(--warning)' }}>
                {studySummary?.weakConcepts?.length ?? 0}
              </span>
              {' / '}
              <span style={{ color: 'var(--success)' }}>
                {studySummary?.strongConcepts?.length ?? 0}
              </span>
            </p>
          </Card>
        </div>

        {studySummary?.totalDocuments > 0 ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Uploaded documents & recent topics */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-base">Recent study materials</h3>
                <Link to="/library" className="text-xs font-bold underline" style={{ color: 'var(--accent)' }}>
                  View all
                </Link>
              </div>
              <ul className="space-y-2.5">
                {studySummary.documents.slice(0, 4).map((d) => (
                  <li
                    key={d.id}
                    className="p-3 rounded-xl border flex items-center justify-between gap-2 text-sm"
                    style={{ backgroundColor: 'var(--surface-alt)', borderColor: 'var(--border)' }}
                  >
                    <div className="min-w-0">
                      <p className="font-bold truncate">{d.title}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {d.file_type.toUpperCase()} · {d.page_count} pages
                      </p>
                    </div>
                    <Link to={`/library/${d.id}`}>
                      <Button variant="secondary" size="sm">
                        Continue
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>

              {studySummary.recentTopics?.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    Recently studied topics
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {studySummary.recentTopics.map((rt) => (
                      <Link key={`${rt.documentId}-${rt.topicId}`} to={`/library/${rt.documentId}`}>
                        <Badge tone="accent">{rt.topicTitle}</Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {/* Performance chart */}
            <Card className="space-y-3">
              <h3 className="font-bold text-base">Document quiz performance</h3>
              {studySummary.scoreHistory?.length > 0 ? (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={studySummary.scoreHistory}>
                      <CartesianGrid stroke={theme.chartColors.grid} strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fill: theme.chartColors.text, fontSize: 11 }} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fill: theme.chartColors.text, fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="score"
                        name="Score (%)"
                        stroke={theme.chartColors.line}
                        strokeWidth={3}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                  Complete a document quiz to see your performance chart.
                </p>
              )}
            </Card>

            {/* Weak concepts & recommended revision */}
            <Card className="space-y-3">
              <h3 className="font-bold text-base">Weak concepts &amp; revision</h3>
              {studySummary.weakConcepts?.length > 0 ? (
                <ul className="space-y-2">
                  {studySummary.weakConcepts.slice(0, 5).map((wc) => (
                    <li
                      key={`${wc.document_id}-${wc.concept}`}
                      className="p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs sm:text-sm"
                      style={{ backgroundColor: 'var(--warning-bg)', borderColor: 'var(--warning)' }}
                    >
                      <span className="font-bold truncate">
                        {wc.concept}{' '}
                        <span className="font-normal opacity-80">({Math.round(wc.mastery * 100)}%)</span>
                      </span>
                      <Link to={`/library/${wc.document_id}`}>
                        <Button size="sm" variant="secondary">
                          Revise
                        </Button>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : studySummary.recommendedRevisions?.length > 0 ? (
                <ul className="space-y-2 text-xs sm:text-sm">
                  {studySummary.recommendedRevisions.slice(0, 4).map((rr, i) => (
                    <li key={i} className="flex items-center justify-between gap-2">
                      <span>• {rr.title}</span>
                      <Link to={`/library/${rr.documentId}`} className="font-bold underline" style={{ color: 'var(--accent)' }}>
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  No weak concepts flagged right now.
                </p>
              )}
            </Card>

            {/* Quiz history & learning activity */}
            <Card className="space-y-3">
              <h3 className="font-bold text-base">Quiz history &amp; activity</h3>
              {studySummary.quizHistory?.length > 0 ? (
                <ul className="space-y-2 text-xs sm:text-sm">
                  {studySummary.quizHistory.slice(0, 4).map((qh) => (
                    <li
                      key={qh.id}
                      className="flex items-center justify-between gap-2 pb-1.5 border-b"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="truncate font-semibold">{qh.topic_title}</span>
                      <Badge tone={qh.scorePercent >= 80 ? 'success' : qh.scorePercent < 60 ? 'warning' : 'accent'}>
                        {qh.scorePercent}%
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
              {studySummary.activity?.length > 0 ? (
                <ul className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {studySummary.activity.slice(0, 4).map((act) => (
                    <li key={act.id} className="truncate">• {act.label}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  No recent study activity yet.
                </p>
              )}
            </Card>
          </div>
        ) : (
          <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Upload a PDF or image in your Study Library to extract text, generate concept maps, take document quizzes, and track weak concepts right here.
            </p>
            <Link to="/library" className="shrink-0">
              <Button>Upload material →</Button>
            </Link>
          </Card>
        )}
      </section>
    </div>
  );
}
