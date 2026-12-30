import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getApiErrorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/index.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { TutorAvatar } from '../components/TutorAvatar.jsx';
import { CartoonVideoPlayer } from '../components/CartoonVideoPlayer.jsx';
import {
  Badge,
  Button,
  Card,
  ProgressRing,
  Skeleton,
  useToast,
} from '../components/ui/index.js';

function useTypedText(fullText, speedMs = 18) {
  const [displayed, setDisplayed] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!fullText) {
      setDisplayed('');
      setDone(true);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setDisplayed(fullText);
      setDone(true);
      return;
    }

    setDisplayed('');
    setDone(false);
    let idx = 0;
    const timer = setInterval(() => {
      idx += 2;
      if (idx >= fullText.length) {
        setDisplayed(fullText);
        setDone(true);
        clearInterval(timer);
      } else {
        setDisplayed(fullText.slice(0, idx));
      }
    }, speedMs);

    return () => clearInterval(timer);
  }, [fullText, speedMs]);

  const skip = useCallback(() => {
    setDisplayed(fullText || '');
    setDone(true);
  }, [fullText]);

  return { displayed, done, skip };
}

function useSpeechSynthesis(targetLang) {
  const [availableVoice, setAvailableVoice] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const utteranceRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAvailableVoice(null);
      return;
    }

    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      if (voices.length === 0) {
        setAvailableVoice(null);
        return;
      }
      if (targetLang === 'te') {
        const teVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('te'));
        setAvailableVoice(teVoice || null);
      } else {
        const enVoice =
          voices.find((v) => v.lang?.toLowerCase().startsWith('en-')) ||
          voices.find((v) => v.lang?.toLowerCase().startsWith('en'));
        setAvailableVoice(enVoice || null);
      }
    };

    pickVoice();
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', pickVoice);
      window.speechSynthesis.cancel();
    };
  }, [targetLang]);

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text) => {
      if (!availableVoice || !text) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = availableVoice;
      u.lang = availableVoice.lang;
      u.rate = 0.96;
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      utteranceRef.current = u;
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    },
    [availableVoice]
  );

  return { canListen: Boolean(availableVoice), speaking, speak, stop };
}

function getLessonLoadingMessages(theme) {
  if (theme.id === 'web_series') {
    return [
      'Setting up the scene…',
      'Briefing your lead mentor…',
      'Cueing the story beat & safety checks…',
    ];
  }
  if (theme.id === 'cartoon') {
    return [
      'Opening the comic panels…',
      'Waking up your sidekick tutor…',
      'Polishing step-by-step adventures…',
    ];
  }
  return [
    'Preparing your study guide…',
    'Organising clear steps and warnings…',
    'Checking recap points…',
  ];
}

function LessonLoadingView({ theme }) {
  const messages = getLessonLoadingMessages(theme);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setIdx((i) => (i + 1) % messages.length), 1700);
    return () => clearInterval(id);
  }, [messages.length]);

  return (
    <div className="max-w-3xl mx-auto space-y-6" role="status" aria-live="polite">
      <Card className="flex items-center gap-4">
        <Skeleton width="5.5rem" height="5.5rem" className="rounded-full shrink-0" />
        <div className="flex-1 space-y-2.5">
          <Badge tone="accent">{theme.words.lesson}</Badge>
          <p className="font-bold text-lg">{messages[idx]}</p>
          <Skeleton width="70%" height="0.85rem" />
        </div>
      </Card>
      {[1, 2, 3].map((n) => (
        <Card key={n} className="space-y-3">
          <Skeleton width="35%" height="1.25rem" />
          <Skeleton width="100%" height="0.9rem" />
          <Skeleton width="90%" height="0.9rem" />
          <Skeleton width="76%" height="0.9rem" />
        </Card>
      ))}
    </div>
  );
}

function SpeechBubble({ text, speaker, tail = 'left', className = '' }) {
  const { displayed, done, skip } = useTypedText(text, 16);

  return (
    <div
      className={`relative p-4 sm:p-5 text-sm sm:text-base leading-relaxed ${className}`}
      style={{
        backgroundColor: 'var(--accent-soft)',
        color: 'var(--text)',
        border: 'var(--border-width) solid var(--border)',
        borderRadius: 'var(--radius-card)',
        boxShadow: 'var(--shadow-btn)',
      }}
      onClick={!done ? skip : undefined}
      title={!done ? 'Click to show full message' : undefined}
    >
      {/* Speech bubble pointer */}
      <span
        aria-hidden="true"
        className={`hidden sm:block absolute w-4 h-4 rotate-45 top-6 ${
          tail === 'left' ? '-left-2' : '-right-2'
        }`}
        style={{
          backgroundColor: 'var(--accent-soft)',
          borderLeft: tail === 'left' ? 'var(--border-width) solid var(--border)' : 'none',
          borderBottom: tail === 'left' ? 'var(--border-width) solid var(--border)' : 'none',
          borderRight: tail === 'right' ? 'var(--border-width) solid var(--border)' : 'none',
          borderTop: tail === 'right' ? 'var(--border-width) solid var(--border)' : 'none',
        }}
      />
      {speaker && (
        <p className="ss-eyebrow font-extrabold mb-1" style={{ color: 'var(--accent)' }}>
          {speaker}
        </p>
      )}
      <p className="font-medium">
        {displayed}
        {!done && (
          <span aria-hidden="true" className="inline-block w-1.5 h-4 ml-0.5 align-middle" style={{ backgroundColor: 'var(--accent)' }} />
        )}
      </p>
    </div>
  );
}

function SceneMarker({ icon, title, right }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="w-9 h-9 rounded-full shrink-0 inline-flex items-center justify-center text-lg"
          style={{
            backgroundColor: 'var(--primary)',
            color: 'var(--primary-text)',
            border: 'var(--border-width) solid var(--border)',
          }}
        >
          {icon}
        </span>
        <h2 className="text-xl sm:text-2xl font-bold">{title}</h2>
      </div>
      {right}
    </div>
  );
}

export function Lesson() {
  const { courseId, topicId } = useParams();
  const { theme, language } = useAuth();
  const t = useT();
  const { showToast } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [doneSteps, setDoneSteps] = useState({});
  const [styleOpen, setStyleOpen] = useState(false);
  const [styleInput, setStyleInput] = useState('');
  const [scope, setScope] = useState('this_topic');
  const [regenerating, setRegenerating] = useState(false);
  const [videoData, setVideoData] = useState(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [showVideo, setShowVideo] = useState(false);

  const lessonLanguage = data?.topic?.language || language;
  const speech = useSpeechSynthesis(lessonLanguage);

  const loadLesson = useCallback(
    async (opts = {}) => {
      speech.stop();
      const isStyleChange = Boolean(opts.style);
      if (isStyleChange) setRegenerating(true);
      else setLoading(true);
      setError('');
      try {
        const res = await api.post(`/topics/${topicId}/lesson`, {
          style: opts.style || undefined,
          scope: opts.scope || 'this_topic',
        });
        setData(res.data);
        setDoneSteps({});
        if (isStyleChange) {
          setStyleOpen(false);
          setStyleInput('');
          showToast('Lesson re-styled!', 'success');
        }
      } catch (err) {
        setError(getApiErrorMessage(err, 'Could not load this lesson.'));
      } finally {
        setLoading(false);
        setRegenerating(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topicId]
  );

  useEffect(() => {
    loadLesson();
  }, [loadLesson]);

  async function handleStyleSubmit(e) {
    e.preventDefault();
    if (!styleInput.trim()) return;
    await loadLesson({ style: styleInput.trim(), scope });
  }

  async function handleLoadVideo(regenerate = false) {
    speech.stop();
    setShowVideo(true);
    if (videoData && !regenerate) return;
    setVideoLoading(true);
    setError('');
    try {
      const res = await api.post(`/topics/${topicId}/video`, { regenerate });
      setVideoData(res.data.video);
      showToast(regenerate ? 'New cartoon video ready!' : 'Cartoon video ready!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate cartoon video.'));
    } finally {
      setVideoLoading(false);
    }
  }

  function handleListenToggle() {
    if (!data?.lesson) return;
    if (speech.speaking) {
      speech.stop();
      return;
    }
    const l = data.lesson;
    const parts = [
      l.tutorIntro,
      l.safetyNotes?.length ? `Safety notes: ${l.safetyNotes.join('. ')}` : '',
      l.explanation,
      l.storyExample,
      ...l.demonstration.map(
        (s, i) =>
          `${s.warning ? `Warning before step ${i + 1}: ${s.warning}. ` : ''}Step ${i + 1}: ${s.title}. ${s.detail}`
      ),
      l.practicePrompt,
      `Recap: ${l.recap.join('. ')}`,
      l.tutorSignOff,
    ].filter(Boolean);
    speech.speak(parts.join('\n\n'));
  }

  if (loading) return <LessonLoadingView theme={theme} />;

  const lesson = data?.lesson;
  const topic = data?.topic;
  const character = data?.character;
  const totalSteps = lesson?.demonstration?.length || 0;
  const completedSteps = Object.values(doneSteps).filter(Boolean).length;
  const stepsPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto space-y-7 pb-28">
      {/* Top breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/courses/${courseId}`}
          className="text-xs font-bold underline"
          style={{ color: 'var(--accent)' }}
        >
          ← {t('backToMap')}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {data?.effectiveStyle && (
            <Badge tone="neutral">
              Style: {data.effectiveStyle} {data.cached ? '· cached' : ''}
            </Badge>
          )}
          {speech.canListen && lesson && (
            <Button
              variant={speech.speaking ? 'primary' : 'secondary'}
              size="sm"
              onClick={handleListenToggle}
              aria-pressed={speech.speaking}
            >
              <span aria-hidden="true">{speech.speaking ? '⏹' : '🔊'}</span>
              <span>{speech.speaking ? 'Stop' : 'Listen'}</span>
            </Button>
          )}
          {lesson && (
            <Button
              variant={showVideo ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => handleLoadVideo(false)}
              disabled={videoLoading}
            >
              <span aria-hidden="true">🎬</span>
              <span>{videoLoading ? 'Directing…' : 'Cartoon video'}</span>
            </Button>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={() => loadLesson()} />

      {showVideo && (
        videoLoading ? (
          <Card className="py-10 text-center space-y-2" role="status" aria-live="polite">
            <p className="text-3xl" aria-hidden="true">🎬</p>
            <p className="font-bold text-base">Directing your animated cartoon explanation…</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Writing 5 lively scenes, narration, subtitles, and visual props.
            </p>
          </Card>
        ) : videoData ? (
          <CartoonVideoPlayer
            video={videoData}
            language={lessonLanguage}
            onRegenerate={() => handleLoadVideo(true)}
            regenerating={videoLoading}
          />
        ) : null
      )}

      {lesson && (
        <>
          {/* TUTOR HEADER */}
          <header className="ss-card p-6 space-y-5">
            <div className="space-y-1.5">
              <Badge tone="primary" icon={theme.icons.lesson}>
                {theme.words.lesson}
              </Badge>
              <h1 className="text-3xl sm:text-4xl font-bold">{topic?.title}</h1>
            </div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
              <div className="flex flex-col items-center gap-2 shrink-0">
                <TutorAvatar character={character} size={108} />
                <div className="text-center">
                  <p className="font-extrabold text-sm">{character?.name}</p>
                  {character?.personality && (
                    <span
                      className="inline-block mt-0.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full max-w-[160px]"
                      style={{
                        backgroundColor: 'var(--surface-alt)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {character.personality}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-1 w-full">
                <SpeechBubble
                  speaker={`${character?.name || theme.words.tutor} says`}
                  text={lesson.tutorIntro}
                  tail="left"
                />
              </div>
            </div>
          </header>

          {/* PROMINENT SAFETY NOTES CARD */}
          {lesson.safetyNotes?.length > 0 && (
            <section
              role="note"
              className="p-5 sm:p-6 space-y-3"
              style={{
                backgroundColor: 'var(--warning-bg)',
                color: 'var(--warning)',
                border: '3px solid var(--warning)',
                borderRadius: 'var(--radius-card)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <h2 className="font-extrabold text-lg flex items-center gap-2">
                <span aria-hidden="true" className="text-xl">
                  🛡️
                </span>
                {t('safetyTitle')}
              </h2>
              <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base font-medium">
                {lesson.safetyNotes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </section>
          )}

          {/* VERTICAL SCENE FLOW */}
          <div className="relative space-y-7">
            {/* Scene 1: Explanation */}
            <section className="space-y-3">
              <SceneMarker icon="💡" title={t('explanation')} />
              <Card>
                <p className="whitespace-pre-line text-sm sm:text-base leading-relaxed">
                  {lesson.explanation}
                </p>
              </Card>
            </section>

            {/* Scene 2: Story (distinct style per genre!) */}
            <section className="space-y-3">
              <SceneMarker icon="📖" title={t('storyExample')} />
              {theme.id === 'web_series' ? (
                /* Screenplay style */
                <div
                  className="p-5 sm:p-6 space-y-3"
                  style={{
                    backgroundColor: '#0b0d14',
                    border: '1px solid rgba(251, 191, 36, 0.4)',
                    borderRadius: '10px',
                    boxShadow: '0 0 28px rgba(251, 191, 36, 0.08)',
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                  }}
                >
                  <p className="text-xs uppercase tracking-[0.2em] font-bold" style={{ color: '#fbbf24' }}>
                    INT. {topic?.title?.toUpperCase()} — SCENE 01
                  </p>
                  <p className="whitespace-pre-line text-sm leading-relaxed" style={{ color: '#eef2fb' }}>
                    {lesson.storyExample}
                  </p>
                  <p className="text-right text-[11px] uppercase tracking-[0.2em]" style={{ color: '#aab4cc' }}>
                    CUT TO:
                  </p>
                </div>
              ) : theme.id === 'cartoon' ? (
                /* Comic-panel style */
                <div
                  className="relative p-5 sm:p-6 pt-8"
                  style={{
                    background:
                      'radial-gradient(rgba(30,27,46,0.08) 1px, transparent 1px), #fff9d6',
                    backgroundSize: '12px 12px',
                    border: '3px solid #1e1b2e',
                    borderRadius: '18px',
                    boxShadow: '6px 6px 0px #1e1b2e',
                    color: '#1e1b2e',
                  }}
                >
                  <span
                    className="absolute -top-3.5 left-4 px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider -rotate-2"
                    style={{
                      backgroundColor: '#fbbf24',
                      border: '2px solid #1e1b2e',
                      borderRadius: '6px',
                    }}
                  >
                    MEANWHILE…
                  </span>
                  <p className="whitespace-pre-line text-sm sm:text-base font-semibold leading-relaxed">
                    {lesson.storyExample}
                  </p>
                </div>
              ) : (
                /* Study quote card */
                <blockquote
                  className="ss-card p-6 pl-6 space-y-1 text-sm sm:text-base leading-relaxed italic"
                  style={{
                    borderLeftWidth: '5px',
                    borderLeftColor: 'var(--primary)',
                    backgroundColor: 'var(--surface)',
                  }}
                >
                  <p className="whitespace-pre-line not-italic">{lesson.storyExample}</p>
                </blockquote>
              )}
            </section>

            {/* Scene 3: Demonstration */}
            <section className="space-y-4">
              <SceneMarker
                icon="🛠️"
                title={t('demonstration')}
                right={
                  totalSteps > 0 ? (
                    <div className="flex items-center gap-2">
                      <ProgressRing value={stepsPct} size={40} strokeWidth={4} label={`${completedSteps}/${totalSteps}`} />
                      <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                        done
                      </span>
                    </div>
                  ) : null
                }
              />

              <ol className="space-y-4">
                {lesson.demonstration.map((step, idx) => {
                  const isDone = Boolean(doneSteps[idx]);
                  return (
                    <li key={idx} className="space-y-2">
                      {/* High-contrast warning banner directly BEFORE its risky step */}
                      {step.warning && (
                        <div
                          role="alert"
                          className="p-4 rounded-xl flex items-start gap-3 text-sm font-bold"
                          style={{
                            backgroundColor: 'var(--danger-bg)',
                            color: 'var(--danger)',
                            border: '2.5px solid var(--danger)',
                          }}
                        >
                          <span aria-hidden="true" className="text-lg shrink-0">
                            ⚠️
                          </span>
                          <div>
                            <span className="uppercase text-[11px] tracking-wider block">
                              Warning before step {idx + 1}
                            </span>
                            <span>{step.warning}</span>
                          </div>
                        </div>
                      )}

                      <Card
                        className="transition-opacity"
                        style={{
                          opacity: isDone ? 0.72 : 1,
                          backgroundColor: isDone ? 'var(--surface-alt)' : 'var(--surface)',
                        }}
                      >
                        <div className="flex items-start gap-3.5">
                          <span
                            className="w-8 h-8 rounded-full shrink-0 text-sm font-extrabold inline-flex items-center justify-center mt-0.5"
                            style={{
                              backgroundColor: isDone ? 'var(--success)' : 'var(--primary)',
                              color: '#ffffff',
                              fontFamily: 'var(--font-display)',
                            }}
                          >
                            {isDone ? '✓' : idx + 1}
                          </span>

                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3
                                className={`font-bold text-base sm:text-lg ${
                                  isDone ? 'line-through opacity-80' : ''
                                }`}
                              >
                                {step.title}
                              </h3>
                              <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none px-2.5 py-1 rounded-full"
                                style={{
                                  backgroundColor: isDone ? 'var(--success-bg)' : 'var(--surface-alt)',
                                  color: isDone ? 'var(--success)' : 'var(--text-muted)',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isDone}
                                  onChange={(e) =>
                                    setDoneSteps((prev) => ({
                                      ...prev,
                                      [idx]: e.target.checked,
                                    }))
                                  }
                                />
                                Mark done
                              </label>
                            </div>

                            <p className="text-sm sm:text-base whitespace-pre-line leading-relaxed">
                              {step.detail}
                            </p>

                            {(step.quantity || step.flame || step.timing) && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {step.quantity && <Badge tone="neutral">Qty: {step.quantity}</Badge>}
                                {step.flame && <Badge tone="warning">Flame: {step.flame}</Badge>}
                                {step.timing && <Badge tone="accent">Time: {step.timing}</Badge>}
                              </div>
                            )}
                          </div>
                        </div>
                      </Card>
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* Scene 4: Try it */}
            <section className="space-y-3">
              <SceneMarker icon="✨" title={t('tryIt')} />
              <Card>
                <p className="text-sm sm:text-base whitespace-pre-line leading-relaxed">
                  {lesson.practicePrompt}
                </p>
              </Card>
            </section>

            {/* Scene 5: Recap */}
            <section className="space-y-3">
              <SceneMarker icon="✅" title={t('recap')} />
              <Card className="space-y-5">
                <ul className="list-disc pl-5 space-y-1.5 text-sm sm:text-base">
                  {lesson.recap.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </Card>
            </section>

            {/* Tutor Sign-off speech bubble */}
            <div className="flex flex-col-reverse sm:flex-row items-center sm:items-end gap-4 pt-2">
              <div className="flex-1 w-full">
                <SpeechBubble
                  speaker={`${character?.name || theme.words.tutor} sign-off`}
                  text={lesson.tutorSignOff}
                  tail="right"
                />
              </div>
              <TutorAvatar character={character} size={84} />
            </div>
          </div>

          {/* STICKY BOTTOM BAR */}
          <div
            className="fixed bottom-0 left-0 right-0 z-30 px-4 py-3 backdrop-blur-md"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--surface) 92%, transparent)',
              borderTop: 'var(--border-width) solid var(--border)',
            }}
          >
            <div className="max-w-3xl mx-auto relative">
              {styleOpen && (
                <Card
                  className="absolute bottom-full left-0 right-0 mb-3 space-y-3"
                  role="dialog"
                  aria-label="Change lesson style"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base flex items-center gap-1.5">
                      <span aria-hidden="true">🪄</span>
                      {t('changeStyleTitle')}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setStyleOpen(false)}
                      aria-label="Close style panel"
                      className="text-sm font-bold px-2 py-0.5 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                  <form onSubmit={handleStyleSubmit} className="space-y-3">
                    <label htmlFor="sticky-style-input" className="sr-only">
                      Describe a new style
                    </label>
                    <input
                      id="sticky-style-input"
                      type="text"
                      autoFocus
                      value={styleInput}
                      onChange={(e) => setStyleInput(e.target.value)}
                      placeholder='e.g. "like a detective mystery" or "super simple & short"'
                      className="ss-input w-full px-3.5 py-2 text-sm"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <fieldset className="flex flex-wrap gap-4 text-sm font-semibold">
                        <legend className="sr-only">Apply style scope</legend>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="sticky-style-scope"
                            value="this_topic"
                            checked={scope === 'this_topic'}
                            onChange={() => setScope('this_topic')}
                          />
                          {t('justThisTopic')}
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name="sticky-style-scope"
                            value="from_now_on"
                            checked={scope === 'from_now_on'}
                            onChange={() => setScope('from_now_on')}
                          />
                          {t('fromNowOn')}
                        </label>
                      </fieldset>
                      <Button
                        type="submit"
                        disabled={regenerating || !styleInput.trim()}
                      >
                        {regenerating ? 'Regenerating…' : `🪄 ${t('applyStyle')}`}
                      </Button>
                    </div>
                  </form>
                </Card>
              )}

              <div className="flex items-center justify-between gap-3">
                <Button
                  variant="secondary"
                  onClick={() => setStyleOpen((o) => !o)}
                  aria-expanded={styleOpen}
                >
                  <span aria-hidden="true">🪄</span>
                  <span>Change style</span>
                </Button>

                <Link
                  to={`/courses/${courseId}/topics/${topicId}/practice`}
                  className="flex-1 sm:flex-none"
                >
                  <Button size="lg" className="w-full sm:w-auto px-8">
                    {theme.icons.practice} Practise →
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
