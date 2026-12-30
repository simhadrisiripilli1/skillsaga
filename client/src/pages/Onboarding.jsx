import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getApiErrorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { SUPPORTED_LANGUAGES, useT } from '../i18n/index.js';
import { THEME_LIST } from '../theme/themes.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ProgressRing,
  Skeleton,
  useToast,
} from '../components/ui/index.js';

const STEPS = [
  { id: 1, key: 'world', label: 'World' },
  { id: 2, key: 'language', label: 'Language' },
  { id: 3, key: 'story', label: 'Your story' },
  { id: 4, key: 'questions', label: 'Quick details' },
  { id: 5, key: 'plan', label: 'Your plan' },
];

const PLACEHOLDER_EXAMPLES = [
  'Cook a perfect omelette',
  'Learn Python in a month',
  'Make my first video edit',
];

const EXAMPLE_CHIPS = [
  {
    label: 'Python loops (1 week)',
    text: 'I want to learn Python loops in 1 week, 1 hour a day. I am a beginner.',
  },
  {
    label: 'Perfect omelette (peanut allergy)',
    text: 'Teach me to make a perfect omelette. I have a pan and a gas stove. I am allergic to peanuts.',
  },
];

function getLoadingMessages(theme, mode) {
  if (mode === 'analyze') {
    return [
      'Reading your learning goal…',
      'Checking safety & equipment details…',
      'Picking the smartest follow-up questions…',
    ];
  }
  if (theme.id === 'web_series') {
    return [
      'Casting your tutor…',
      'Writing episode 1…',
      'Mapping out Season 1 cliffhangers…',
      'Checking if your deadline is realistic…',
    ];
  }
  if (theme.id === 'cartoon') {
    return [
      'Casting your sidekick tutor…',
      'Sketching World 1 & Level 1…',
      'Double-checking allergies & safety notes…',
      'Adding bouncy checkpoints to your map…',
    ];
  }
  return [
    'Organising your chapter outline…',
    'Assigning your lesson guide…',
    'Verifying safety & prerequisites…',
    'Checking timeline feasibility…',
  ];
}

function useTypewriterPlaceholder(phrases, active) {
  const [text, setText] = useState(phrases[0]);

  useEffect(() => {
    if (!active) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setText(phrases[0]);
      return;
    }

    let phraseIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer;

    const tick = () => {
      const current = phrases[phraseIdx];
      if (!deleting) {
        charIdx += 1;
        setText(current.slice(0, charIdx));
        if (charIdx >= current.length) {
          deleting = true;
          timer = setTimeout(tick, 1700);
          return;
        }
        timer = setTimeout(tick, 55);
      } else {
        charIdx -= 1;
        setText(current.slice(0, charIdx));
        if (charIdx <= 0) {
          deleting = false;
          phraseIdx = (phraseIdx + 1) % phrases.length;
          timer = setTimeout(tick, 320);
          return;
        }
        timer = setTimeout(tick, 30);
      }
    };

    timer = setTimeout(tick, 200);
    return () => clearTimeout(timer);
  }, [phrases, active]);

  return text;
}

function MiniWorldPreview({ item }) {
  return (
    <div
      className="p-3 rounded-xl space-y-2.5 text-left"
      style={{
        background: item.previewBg,
        color: item.previewText,
        border:
          item.id === 'cartoon'
            ? '2px solid #1e1b2e'
            : item.id === 'web_series'
            ? '1px solid rgba(244,63,94,0.45)'
            : '1px solid #d7dfeb',
        boxShadow:
          item.id === 'cartoon'
            ? '3px 3px 0 #1e1b2e'
            : item.id === 'web_series'
            ? '0 0 18px rgba(225,29,72,0.22)'
            : '0 1px 2px rgba(15,23,42,0.06)',
        borderRadius: item.id === 'cartoon' ? '14px' : item.id === 'web_series' ? '8px' : '6px',
      }}
      aria-hidden="true"
    >
      <div className="flex items-center justify-between text-[10px] font-bold opacity-85 uppercase tracking-wider">
        <span>{item.words.chapter} 1</span>
        <span>{item.icons.brand}</span>
      </div>
      <div
        className="p-2 rounded-lg text-[11px] font-bold flex items-center gap-2"
        style={{
          backgroundColor:
            item.id === 'web_series' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.85)',
        }}
      >
        <span>{item.icons.topic}</span>
        <span>{item.words.topic} 1 · Starter</span>
      </div>
      <div className="flex items-center gap-1.5 text-[10px] opacity-90">
        <span
          className="px-2 py-0.5 rounded-full font-bold"
          style={{
            backgroundColor: item.tokens['--primary'],
            color: '#fff',
          }}
        >
          {item.words.tutor}
        </span>
        <span>{item.words.previewTutor}</span>
      </div>
    </div>
  );
}

function AiLoadingScreen({ theme, mode }) {
  const messages = getLoadingMessages(theme, mode);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
    const id = setInterval(() => {
      setIdx((prev) => (prev + 1) % messages.length);
    }, 1800);
    return () => clearInterval(id);
  }, [mode, theme.id, messages.length]);

  return (
    <div
      className="ss-step-enter space-y-6"
      role="status"
      aria-live="polite"
      aria-label={messages[idx]}
    >
      <Card className="text-center space-y-4 py-8">
        <div className="flex justify-center">
          <ProgressRing
            value={Math.min(92, 24 + ((idx + 1) * 68) / messages.length)}
            size={76}
            strokeWidth={7}
            label={theme.icons.brand}
          />
        </div>
        <div className="space-y-1.5">
          <Badge tone="accent">{theme.words.lesson}</Badge>
          <h2 className="text-2xl font-bold">{messages[idx]}</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Personalising your {theme.words.chapterPlural.toLowerCase()}, tutors, and safety checks.
          </p>
        </div>
      </Card>

      {/* Plan skeleton */}
      <div className="space-y-4" aria-hidden="true">
        {[1, 2].map((ch) => (
          <Card key={ch} className="space-y-3">
            <div className="flex items-center gap-3">
              <Skeleton width="2.75rem" height="2.75rem" className="rounded-full shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton width="8rem" height="0.75rem" />
                <Skeleton width="55%" height="1.25rem" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 pl-4">
              <div
                className="p-3.5 rounded-xl border space-y-2"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
              >
                <Skeleton width="65%" height="1rem" />
                <Skeleton width="90%" height="0.75rem" />
              </div>
              <div
                className="p-3.5 rounded-xl border space-y-2"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
              >
                <Skeleton width="72%" height="1rem" />
                <Skeleton width="82%" height="0.75rem" />
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function Onboarding() {
  const {
    genre,
    language,
    theme,
    setActiveGenre,
    setActiveLanguage,
    updatePreferences,
  } = useAuth();
  const t = useT();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1); // 1..5
  const [requestText, setRequestText] = useState('');
  const [profile, setProfile] = useState(null);
  const [missingQuestions, setMissingQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [draftCourse, setDraftCourse] = useState(null);
  const [aiMode, setAiMode] = useState(null); // null | 'analyze' | 'plan' | 'approve'
  const [error, setError] = useState('');
  const [safeAlternative, setSafeAlternative] = useState('');

  const animatedPlaceholder = useTypewriterPlaceholder(
    PLACEHOLDER_EXAMPLES,
    step === 3 && !requestText
  );

  function handleBack() {
    setError('');
    setSafeAlternative('');
    if (step === 1) {
      navigate('/dashboard');
      return;
    }
    if (step === 5 && missingQuestions.length === 0) {
      setStep(3);
      return;
    }
    setStep((s) => Math.max(1, s - 1));
  }

  async function savePreferencesQuietly(prefs) {
    try {
      await updatePreferences(prefs);
    } catch {
      // Keep the user's live local selection even if saving briefly fails.
    }
  }

  async function handleWorldNext() {
    await savePreferencesQuietly({ genre });
    setStep(2);
  }

  async function handleLanguageNext() {
    await savePreferencesQuietly({ language });
    setStep(3);
  }

  async function handleAnalyze(e) {
    e.preventDefault();
    if (requestText.trim().length < 5) return;
    setError('');
    setSafeAlternative('');
    setAiMode('analyze');
    try {
      const res = await api.post('/courses/analyze', {
        request: requestText.trim(),
        genre,
        language,
      });
      setProfile(res.data.profile);
      const questions = res.data.missingQuestions || [];
      setMissingQuestions(questions);
      setAnswers({});
      if (questions.length > 0) {
        setAiMode(null);
        setStep(4);
      } else {
        await buildPlan({});
      }
    } catch (err) {
      setAiMode(null);
      setError(getApiErrorMessage(err, 'Could not analyze your request.'));
      setSafeAlternative(err?.response?.data?.error?.safeAlternative || '');
    }
  }

  async function buildPlan(submittedAnswers) {
    setError('');
    setSafeAlternative('');
    setAiMode('plan');
    try {
      const res = await api.post('/courses', {
        request: requestText.trim(),
        genre,
        language,
        answers: submittedAnswers,
      });
      setDraftCourse(res.data.course);
      setStep(5);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not build your plan.'));
    } finally {
      setAiMode(null);
    }
  }

  function updateTopicTitle(chIdx, tIdx, newTitle) {
    setDraftCourse((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch, i) =>
        i !== chIdx
          ? ch
          : {
              ...ch,
              topics: ch.topics.map((topic, j) =>
                j === tIdx ? { ...topic, title: newTitle } : topic
              ),
            }
      ),
    }));
  }

  function moveTopic(chIdx, tIdx, dir) {
    setDraftCourse((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch, i) => {
        if (i !== chIdx) return ch;
        const target = tIdx + dir;
        if (target < 0 || target >= ch.topics.length) return ch;
        const topics = [...ch.topics];
        const [moved] = topics.splice(tIdx, 1);
        topics.splice(target, 0, moved);
        return { ...ch, topics };
      }),
    }));
  }

  function deleteTopic(chIdx, tIdx) {
    setDraftCourse((prev) => {
      const total = prev.chapters.reduce((acc, c) => acc + c.topics.length, 0);
      if (total <= 1) {
        showToast('Your plan needs at least one topic.', 'warning');
        return prev;
      }
      const chapters = prev.chapters
        .map((ch, i) =>
          i !== chIdx
            ? ch
            : { ...ch, topics: ch.topics.filter((_, j) => j !== tIdx) }
        )
        .filter((ch) => ch.topics.length > 0);
      return { ...prev, chapters };
    });
  }

  async function handleStartSaga() {
    if (!draftCourse) return;
    setError('');
    setAiMode('approve');
    try {
      await api.put(`/courses/${draftCourse.id}/plan`, {
        title: draftCourse.title.trim() || 'My SkillSaga',
        chapters: draftCourse.chapters.map((ch) => ({
          id: ch.id,
          title: ch.title,
          guide_character: ch.guide_character,
          topics: ch.topics.map((topic) => ({
            id: topic.id,
            title: topic.title.trim() || 'Untitled topic',
            summary: topic.summary || '',
            check_type: topic.check_type || 'quiz',
            character: topic.character,
            is_remedial: Boolean(topic.is_remedial),
          })),
        })),
      });
      await api.post(`/courses/${draftCourse.id}/approve`);
      showToast('Your saga has begun!', 'success');
      navigate(`/courses/${draftCourse.id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not approve the plan.'));
    } finally {
      setAiMode(null);
    }
  }

  const isBusyLoadingPlan = aiMode === 'analyze' || aiMode === 'plan';
  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="min-h-[75vh] max-w-4xl mx-auto flex flex-col gap-6 pb-8">
      {/* Top wizard progress bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={handleBack} disabled={Boolean(aiMode)}>
            ← {step === 1 ? t('navDashboard') : 'Back'}
          </Button>
          <span
            className="ss-eyebrow font-extrabold"
            style={{ color: 'var(--text-muted)', letterSpacing: 'var(--tracking-label)' }}
          >
            Step {step} of {STEPS.length} · {STEPS[step - 1].label}
          </span>
        </div>

        <div
          className="grid grid-cols-5 gap-2"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Onboarding step ${step} of ${STEPS.length}`}
        >
          {STEPS.map((s) => {
            const done = s.id < step;
            const current = s.id === step;
            return (
              <div key={s.id} className="space-y-1.5">
                <div
                  className="h-2.5 rounded-full transition-all"
                  style={{
                    backgroundColor:
                      done || current ? 'var(--primary)' : 'var(--surface-alt)',
                    border: current ? '1.5px solid var(--border)' : '1px solid transparent',
                    opacity: done ? 0.72 : 1,
                  }}
                />
                <span
                  className="hidden sm:block text-[11px] font-bold truncate"
                  style={{
                    color: current ? 'var(--text)' : 'var(--text-muted)',
                  }}
                >
                  {s.id}. {s.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <ErrorBanner message={error} safeAlternative={safeAlternative} />

      {/* Themed AI loading screen */}
      {isBusyLoadingPlan ? (
        <AiLoadingScreen theme={theme} mode={aiMode} />
      ) : (
        <>
          {/* STEP 1: Choose your world */}
          {step === 1 && (
            <section key="step-1" className="ss-step-enter space-y-6">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <Badge tone="accent" icon={theme.icons.brand}>
                  Step 1
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-bold">{t('pickGenre')}</h1>
                <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                  Tap a world to transform the entire experience live. You can switch anytime later.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                {THEME_LIST.map((item) => {
                  const selected = genre === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveGenre(item.id)}
                      aria-pressed={selected}
                      className="ss-card ss-card-interactive p-5 text-left flex flex-col gap-4 cursor-pointer h-full"
                      style={{
                        borderColor: selected ? 'var(--primary)' : 'var(--border)',
                        boxShadow: selected
                          ? '0 0 0 3px var(--primary), var(--shadow-card)'
                          : 'var(--shadow-card)',
                      }}
                    >
                      <MiniWorldPreview item={item} />
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-lg font-bold">
                            {language === 'te' ? item.labelTe : item.label}
                          </h2>
                          {selected && <Badge tone="primary">Selected</Badge>}
                        </div>
                        <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                          {language === 'te' ? item.descriptionTe : item.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button variant="secondary" onClick={handleBack}>
                  ← Back
                </Button>
                <Button size="lg" onClick={handleWorldNext}>
                  Next: Choose language →
                </Button>
              </div>
            </section>
          )}

          {/* STEP 2: Choose your language */}
          {step === 2 && (
            <section key="step-2" className="ss-step-enter space-y-6">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <Badge tone="accent" icon="🌐">
                  Step 2
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-bold">{t('pickLanguage')}</h1>
                <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                  Your buttons, plans, stories, and practice questions will speak this language.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 max-w-2xl mx-auto w-full">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const selected = language === lang.id;
                  const sampleLine =
                    lang.id === 'te'
                      ? 'ఏ నైపుణ్యమైనా. మీ ప్రపంచం. మీ భాష.'
                      : 'Any skill. Your world. Your language.';
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setActiveLanguage(lang.id)}
                      aria-pressed={selected}
                      className="ss-card ss-card-interactive p-6 text-left space-y-3 cursor-pointer"
                      style={{
                        borderColor: selected ? 'var(--primary)' : 'var(--border)',
                        boxShadow: selected
                          ? '0 0 0 3px var(--primary), var(--shadow-card)'
                          : 'var(--shadow-card)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-3xl font-extrabold" style={{ fontFamily: 'var(--font-display)' }}>
                          {lang.id === 'te' ? 'తె' : 'En'}
                        </span>
                        {selected && <Badge tone="primary">Selected</Badge>}
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-xl font-bold">{lang.native}</h2>
                        <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                          {lang.label}
                          {lang.id === 'te' ? ' · Technical words & code stay in English' : ' · Clear, friendly explanations'}
                        </p>
                      </div>
                      <p
                        className="text-sm p-3 rounded-xl"
                        style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--text)' }}
                      >
                        “{sampleLine}”
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 max-w-2xl mx-auto w-full">
                <Button variant="secondary" onClick={handleBack}>
                  ← Back
                </Button>
                <Button size="lg" onClick={handleLanguageNext}>
                  Next: Tell your story →
                </Button>
              </div>
            </section>
          )}

          {/* STEP 3: Tell your story */}
          {step === 3 && (
            <form
              key="step-3"
              onSubmit={handleAnalyze}
              className="ss-step-enter space-y-6 max-w-2xl mx-auto w-full"
            >
              <div className="text-center space-y-2">
                <Badge tone="accent" icon={theme.icons.lesson}>
                  Step 3
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-bold">Tell your story</h1>
                <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                  Include your deadline, daily time, level, tools, or allergies—we tailor everything around you.
                </p>
              </div>

              <Card className="space-y-5">
                <div className="space-y-2">
                  <label htmlFor="goal-input" className="block text-sm font-bold">
                    {t('whatToLearn')}
                  </label>
                  <textarea
                    id="goal-input"
                    rows={5}
                    required
                    value={requestText}
                    onChange={(e) => setRequestText(e.target.value)}
                    placeholder={animatedPlaceholder || PLACEHOLDER_EXAMPLES[0]}
                    className="ss-input w-full p-4 text-base sm:text-lg leading-relaxed resize-y"
                  />
                </div>

                <div className="space-y-2">
                  <p
                    className="ss-eyebrow font-extrabold"
                    style={{ color: 'var(--text-muted)', letterSpacing: 'var(--tracking-label)' }}
                  >
                    {t('tryExample')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {EXAMPLE_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setRequestText(chip.text)}
                        className="ss-btn ss-btn-secondary px-4 py-2 text-xs sm:text-sm"
                      >
                        <span aria-hidden="true">✦</span>
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" onClick={handleBack}>
                  ← Back
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  disabled={requestText.trim().length < 5}
                >
                  {t('analyzeBtn')} →
                </Button>
              </div>
            </form>
          )}

          {/* STEP 4: A few quick questions */}
          {step === 4 && (
            <section
              key="step-4"
              className="ss-step-enter space-y-6 max-w-2xl mx-auto w-full"
            >
              <div className="text-center space-y-2">
                <Badge tone="accent" icon="💬">
                  Step 4
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-bold">A few quick questions</h1>
                <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                  {profile?.goal
                    ? `Got it: “${profile.goal}”. Answering these makes your plan safer and more realistic.`
                    : 'These optional details help us personalise your plan.'}
                </p>
              </div>

              <Card className="space-y-5">
                {missingQuestions.map((q, idx) => (
                  <div key={q.id} className="space-y-1.5">
                    <label htmlFor={`q-${q.id}`} className="block text-sm font-bold">
                      {idx + 1}. {q.question}
                    </label>
                    <input
                      id={`q-${q.id}`}
                      type="text"
                      value={answers[q.id] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      className="ss-input w-full px-4 py-2.5 text-sm"
                      placeholder="Optional — leave blank to skip"
                    />
                  </div>
                ))}
              </Card>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" onClick={handleBack}>
                  ← Back
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => buildPlan({})}>
                    {t('skipQuestions')}
                  </Button>
                  <Button size="lg" onClick={() => buildPlan(answers)}>
                    {t('buildPlanBtn')} →
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* STEP 5: Your plan (visual path) */}
          {step === 5 && draftCourse && (
            <section key="step-5" className="ss-step-enter space-y-6">
              <div className="text-center max-w-2xl mx-auto space-y-2">
                <Badge tone="primary" icon={theme.icons.chapter}>
                  Step 5 · Draft ready
                </Badge>
                <h1 className="text-3xl sm:text-4xl font-bold">Your {theme.words.chapter.toLowerCase()} plan</h1>
                <p className="text-sm sm:text-base" style={{ color: 'var(--text-muted)' }}>
                  Rename any {theme.words.topic.toLowerCase()}, reorder with arrows, or trim items before starting.
                </p>
              </div>

              <Card className="space-y-4">
                <div className="space-y-1">
                  <label
                    htmlFor="plan-title"
                    className="ss-eyebrow font-extrabold"
                    style={{ color: 'var(--text-muted)', letterSpacing: 'var(--tracking-label)' }}
                  >
                    Saga title
                  </label>
                  <input
                    id="plan-title"
                    type="text"
                    value={draftCourse.title}
                    onChange={(e) =>
                      setDraftCourse((prev) => ({ ...prev, title: e.target.value }))
                    }
                    className="ss-input w-full px-4 py-2.5 text-xl font-bold"
                  />
                </div>

                {draftCourse.feasibility && (
                  <div
                    role="note"
                    className="p-4 rounded-xl border-2 text-sm flex items-start gap-3"
                    style={{
                      backgroundColor: draftCourse.feasibility.realistic
                        ? 'var(--success-bg)'
                        : 'var(--warning-bg)',
                      color: draftCourse.feasibility.realistic
                        ? 'var(--success)'
                        : 'var(--warning)',
                      borderColor: 'currentColor',
                    }}
                  >
                    <span className="text-lg shrink-0" aria-hidden="true">
                      {draftCourse.feasibility.realistic ? '✓' : '⚠'}
                    </span>
                    <div>
                      <strong className="block">
                        {draftCourse.feasibility.realistic
                          ? 'Realistic timeline'
                          : 'Honest timeline heads-up'}
                      </strong>
                      <span>{draftCourse.feasibility.note}</span>
                    </div>
                  </div>
                )}
              </Card>

              {/* Visual path of chapters & topics */}
              <div className="relative space-y-6">
                {draftCourse.chapters.map((ch, chIdx) => (
                  <Card key={ch.id} className="space-y-5">
                    <div className="flex flex-wrap items-center gap-3.5 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
                      <Avatar character={ch.guide_character} size="lg" />
                      <div className="min-w-0 flex-1">
                        <p
                          className="ss-eyebrow font-extrabold"
                          style={{ color: 'var(--primary)', letterSpacing: 'var(--tracking-label)' }}
                        >
                          {theme.icons.chapter} {theme.words.chapter} {chIdx + 1} · Guide: {ch.guide_character?.name}
                        </p>
                        <h2 className="text-xl sm:text-2xl font-bold">{ch.title}</h2>
                        {ch.guide_character?.personality && (
                          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {ch.guide_character.personality}
                          </p>
                        )}
                      </div>
                    </div>

                    <ol
                      className="relative pl-6 space-y-3"
                      style={{ borderLeft: '3px dashed var(--border)' }}
                    >
                      {ch.topics.map((topic, tIdx) => (
                        <li key={topic.id} className="relative">
                          <span
                            aria-hidden="true"
                            className="w-4 h-4 rounded-full absolute -left-[33px] top-6 flex items-center justify-center text-[9px] font-extrabold"
                            style={{
                              backgroundColor: 'var(--primary)',
                              color: 'var(--primary-text)',
                              border: '2px solid var(--surface)',
                            }}
                          >
                            {tIdx + 1}
                          </span>

                          <div
                            className="p-4 rounded-xl border flex flex-col sm:flex-row sm:items-start gap-3.5"
                            style={{
                              backgroundColor: 'var(--surface-alt)',
                              borderColor: 'var(--border)',
                              borderRadius: 'var(--radius-input)',
                            }}
                          >
                            <Avatar character={topic.character} size="md" />
                            <div className="flex-1 min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone="neutral">
                                  {theme.words.topic} {tIdx + 1}
                                </Badge>
                                <Badge tone="accent">
                                  {topic.check_type === 'checklist' ? 'Checklist' : 'Quiz'}
                                </Badge>
                              </div>
                              <div>
                                <label htmlFor={`topic-${topic.id}`} className="sr-only">
                                  Rename {theme.words.topic} {tIdx + 1}
                                </label>
                                <input
                                  id={`topic-${topic.id}`}
                                  type="text"
                                  value={topic.title}
                                  onChange={(e) =>
                                    updateTopicTitle(chIdx, tIdx, e.target.value)
                                  }
                                  className="ss-input w-full px-3 py-1.5 text-sm sm:text-base font-bold"
                                />
                              </div>
                              <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                                {topic.summary}
                              </p>
                              <p className="text-xs">
                                <strong>{topic.character?.name}</strong>
                                {topic.character?.personality ? ` · ${topic.character.personality}` : ''}
                              </p>
                            </div>

                            <div className="flex sm:flex-col items-center gap-1.5 shrink-0">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => moveTopic(chIdx, tIdx, -1)}
                                disabled={tIdx === 0}
                                aria-label={`Move ${topic.title} up`}
                                className="px-2.5"
                              >
                                ↑
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => moveTopic(chIdx, tIdx, 1)}
                                disabled={tIdx === ch.topics.length - 1}
                                aria-label={`Move ${topic.title} down`}
                                className="px-2.5"
                              >
                                ↓
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => deleteTopic(chIdx, tIdx)}
                                aria-label={`Delete ${topic.title}`}
                                className="px-2.5"
                                style={{ color: 'var(--danger)' }}
                              >
                                ✕
                              </Button>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </Card>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <Button variant="secondary" onClick={handleBack} disabled={aiMode === 'approve'}>
                  ← Back
                </Button>
                <Button
                  size="lg"
                  onClick={handleStartSaga}
                  disabled={aiMode === 'approve'}
                  className="px-8 py-3.5 text-base sm:text-lg"
                >
                  {aiMode === 'approve' ? 'Launching your saga…' : `${theme.icons.brand} Start my saga`}
                </Button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
