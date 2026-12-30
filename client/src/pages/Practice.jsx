import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getApiErrorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/index.js';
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

function getWrongEncouragement(theme) {
  if (theme.id === 'cartoon') return 'Close bounce! Check the tip below and keep rolling.';
  if (theme.id === 'web_series') return 'Plot twist—good guess. Here is what actually happened.';
  return 'Not quite. Review the explanation below before moving on.';
}

function getCorrectPraise(theme) {
  if (theme.id === 'cartoon') return 'Bullseye! Nice one!';
  if (theme.id === 'web_series') return 'Nailed the scene!';
  return 'Correct.';
}

function ConfettiBurst({ active }) {
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const pieces = useMemo(() => {
    const colors = ['#ec4899', '#fbbf24', '#0284c7', '#22c55e', '#a855f7', '#f43f5e'];
    return Array.from({ length: 28 }, (_, i) => ({
      id: i,
      left: `${4 + ((i * 3.4) % 92)}%`,
      color: colors[i % colors.length],
      drift: `${((i % 2 === 0 ? 1 : -1) * (20 + ((i * 17) % 85)))}px`,
      delay: `${(i % 7) * 0.09}s`,
      dur: `${1.8 + (i % 5) * 0.22}s`,
    }));
  }, []);

  if (!active || reduced) return null;

  return (
    <div aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="ss-confetti-piece"
          style={{
            left: p.left,
            backgroundColor: p.color,
            '--drift-x': p.drift,
            '--fall-delay': p.delay,
            '--fall-dur': p.dur,
          }}
        />
      ))}
    </div>
  );
}

function MasteryChangeBar({ oldMastery, newMastery, status }) {
  const oldPct = Math.round((Number(oldMastery) || 0) * 100);
  const newPct = Math.round((Number(newMastery) || 0) * 100);
  const [barPct, setBarPct] = useState(oldPct);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setBarPct(newPct);
      return;
    }
    const timer = setTimeout(() => setBarPct(newPct), 160);
    return () => clearTimeout(timer);
  }, [oldPct, newPct]);

  const fillColor =
    status === 'mastered'
      ? 'var(--success)'
      : status === 'weak'
      ? 'var(--warning)'
      : 'var(--accent)';

  return (
    <div className="space-y-2 text-left max-w-md mx-auto w-full">
      <div className="flex items-center justify-between text-sm font-bold">
        <span>Mastery</span>
        <span>
          {oldPct}% → <strong style={{ color: fillColor }}>{newPct}%</strong>
        </span>
      </div>
      <div
        className="h-3.5 rounded-full overflow-hidden border"
        style={{ backgroundColor: 'var(--surface-alt)', borderColor: 'var(--border)' }}
        role="progressbar"
        aria-valuenow={newPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Mastery changed from ${oldPct} percent to ${newPct} percent`}
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${barPct}%`,
            backgroundColor: fillColor,
            transition: 'width 750ms var(--ease)',
          }}
        />
      </div>
    </div>
  );
}

export function Practice() {
  const { courseId, topicId } = useParams();
  const { theme } = useAuth();
  const t = useT();
  const { showToast } = useToast();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [checkedMap, setCheckedMap] = useState({}); // { [qIdx]: { correct, correctIndex, explanation } }
  const [checkingIdx, setCheckingIdx] = useState(null);
  const [checkedSteps, setCheckedSteps] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [replanning, setReplanning] = useState(false);
  const [replanResult, setReplanResult] = useState(null);

  const startPractice = useCallback(async () => {
    setLoading(true);
    setError('');
    setResult(null);
    setReplanResult(null);
    setCurrentIdx(0);
    setAnswers({});
    setCheckedMap({});
    setCheckedSteps({});
    try {
      const res = await api.post(`/topics/${topicId}/practice`);
      setSession(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate practice.'));
    } finally {
      setLoading(false);
    }
  }, [topicId]);

  useEffect(() => {
    startPractice();
  }, [startPractice]);

  const isChecklist = session?.check_type === 'checklist';
  const questions = session?.questions || [];
  const allAnswered =
    questions.length > 0 && questions.every((_, idx) => answers[idx] !== undefined);

  const chooseOption = useCallback(
    async (qIdx, optIdx) => {
      if (!session || checkedMap[qIdx] || checkingIdx !== null) return;
      setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }));
      setCheckingIdx(qIdx);
      setError('');
      try {
        const res = await api.post(`/attempts/${session.attemptId}/check-question`, {
          index: qIdx,
          answer: optIdx,
        });
        setCheckedMap((prev) => ({ ...prev, [qIdx]: res.data }));
      } catch (err) {
        // Allow retry if network blipped.
        setAnswers((prev) => {
          const copy = { ...prev };
          delete copy[qIdx];
          return copy;
        });
        setError(getApiErrorMessage(err, 'Could not check your answer.'));
      } finally {
        setCheckingIdx(null);
      }
    },
    [session, checkedMap, checkingIdx]
  );

  const handleSubmit = useCallback(async () => {
    if (!session || submitting) return;
    const answerArray = Array.from({ length: questions.length }, (_, i) => answers[i]);
    if (answerArray.some((v) => v === undefined)) {
      setError('Please answer every question before submitting.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const payload = { answers: answerArray };
      if (isChecklist) {
        payload.checkedSteps = Object.entries(checkedSteps)
          .filter(([, checked]) => checked)
          .map(([id]) => id);
      }
      const res = await api.post(`/attempts/${session.attemptId}/submit`, payload);
      setResult(res.data);
      if (res.data.status === 'mastered') {
        showToast('Topic mastered!', 'success');
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not submit your answers.'));
    } finally {
      setSubmitting(false);
    }
  }, [session, submitting, questions.length, answers, isChecklist, checkedSteps, showToast]);

  // Keyboard shortcuts for quiz mode: 1-4 choose option, Enter advances/submits.
  useEffect(() => {
    if (!session || result || isChecklist) return;

    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      if (['1', '2', '3', '4'].includes(e.key)) {
        const optIdx = Number(e.key) - 1;
        if (questions[currentIdx]?.options?.[optIdx] !== undefined) {
          e.preventDefault();
          chooseOption(currentIdx, optIdx);
        }
      } else if (e.key === 'Enter' && checkedMap[currentIdx]) {
        e.preventDefault();
        if (currentIdx < questions.length - 1) {
          setCurrentIdx((i) => i + 1);
        } else if (allAnswered) {
          handleSubmit();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, result, isChecklist, currentIdx, questions, checkedMap, allAnswered, chooseOption, handleSubmit]);

  async function handleReplan() {
    setReplanning(true);
    setError('');
    try {
      const res = await api.post(`/courses/${courseId}/replan`);
      setReplanResult(res.data);
      showToast('Your plan has been updated.', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not update your plan.'));
    } finally {
      setReplanning(false);
    }
  }

  if (loading) return <PageSkeleton label="Creating adaptive practice…" />;

  const currentFeedback = checkedMap[currentIdx];

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-8">
      <ConfettiBurst active={result?.status === 'mastered'} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/courses/${courseId}`}
          className="text-xs font-bold underline"
          style={{ color: 'var(--accent)' }}
        >
          ← {t('backToMap')}
        </Link>
        {session?.difficulty && (
          <Badge tone="neutral">Difficulty: {session.difficulty}</Badge>
        )}
      </div>

      <ErrorBanner message={error} onRetry={!session ? startPractice : undefined} />

      {session && !result && (
        <div className="space-y-5">
          <div className="space-y-1">
            <Badge tone="primary" icon={theme.icons.practice}>
              {theme.words.practice}
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold pt-1">
              {session.topic?.title}
            </h1>
          </div>

          {isChecklist ? (
            <>
              <Card className="space-y-4">
                <h2 className="text-lg font-bold">Tick off each step as you do it</h2>
                <ul className="space-y-3">
                  {session.steps?.map((step, idx) => (
                    <li key={step.id} className="space-y-2">
                      {step.warning && (
                        <div
                          role="alert"
                          className="p-3 rounded-xl border-2 text-xs sm:text-sm font-bold flex items-start gap-2"
                          style={{
                            backgroundColor: 'var(--danger-bg)',
                            borderColor: 'var(--danger)',
                            color: 'var(--danger)',
                          }}
                        >
                          <span aria-hidden="true">⚠️</span>
                          <span>{step.warning}</span>
                        </div>
                      )}
                      <label
                        className="flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer"
                        style={{
                          backgroundColor: checkedSteps[step.id]
                            ? 'var(--success-bg)'
                            : 'var(--surface-alt)',
                          borderColor: checkedSteps[step.id]
                            ? 'var(--success)'
                            : 'var(--border)',
                        }}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 w-4 h-4"
                          checked={Boolean(checkedSteps[step.id])}
                          onChange={(e) =>
                            setCheckedSteps((prev) => ({
                              ...prev,
                              [step.id]: e.target.checked,
                            }))
                          }
                        />
                        <span className="text-sm sm:text-base">
                          <strong>{idx + 1}.</strong> {step.text}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="space-y-6">
                <h2 className="text-lg font-bold">Quick check questions</h2>
                {questions.map((q, qIdx) => {
                  const fb = checkedMap[qIdx];
                  return (
                    <fieldset key={qIdx} className="space-y-3">
                      <legend className="font-bold text-sm sm:text-base">
                        {qIdx + 1}. {q.question}
                      </legend>
                      <div className="space-y-2">
                        {q.options.map((opt, optIdx) => {
                          const picked = answers[qIdx] === optIdx;
                          const isCorrectOpt = fb && fb.correctIndex === optIdx;
                          const isWrongPick = fb && picked && !fb.correct;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={Boolean(fb) || checkingIdx !== null}
                              onClick={() => chooseOption(qIdx, optIdx)}
                              aria-pressed={picked}
                              className={`w-full text-left p-3.5 rounded-xl border-2 text-sm cursor-pointer transition-all flex items-center gap-3 ${
                                isCorrectOpt
                                  ? 'ss-feedback-pop'
                                  : isWrongPick
                                  ? 'ss-feedback-nudge'
                                  : ''
                              }`}
                              style={{
                                backgroundColor: isCorrectOpt
                                  ? 'var(--success-bg)'
                                  : isWrongPick
                                  ? 'var(--danger-bg)'
                                  : picked
                                  ? 'var(--accent-soft)'
                                  : 'var(--surface-alt)',
                                borderColor: isCorrectOpt
                                  ? 'var(--success)'
                                  : isWrongPick
                                  ? 'var(--danger)'
                                  : picked
                                  ? 'var(--accent)'
                                  : 'var(--border)',
                              }}
                            >
                              <span className="w-6 h-6 rounded-full shrink-0 text-xs font-extrabold flex items-center justify-center border"
                                style={{ borderColor: 'currentColor' }}
                              >
                                {isCorrectOpt ? '✓' : isWrongPick ? '✕' : optIdx + 1}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                      {fb && (
                        <div
                          role="status"
                          className="p-3.5 rounded-xl text-sm ss-feedback-pop"
                          style={{
                            backgroundColor: fb.correct ? 'var(--success-bg)' : 'var(--warning-bg)',
                            color: fb.correct ? 'var(--success)' : 'var(--warning)',
                          }}
                        >
                          <p className="font-extrabold">
                            {fb.correct ? getCorrectPraise(theme) : getWrongEncouragement(theme)}
                          </p>
                          <p className="mt-1 opacity-95">{fb.explanation}</p>
                        </div>
                      )}
                    </fieldset>
                  );
                })}
              </Card>

              <div className="flex justify-end">
                <Button
                  size="lg"
                  disabled={submitting || !allAnswered}
                  onClick={handleSubmit}
                >
                  {submitting ? 'Saving results…' : t('submitBtn')} →
                </Button>
              </div>
            </>
          ) : (
            /* Quiz mode: ONE question per screen with keyboard shortcuts 1-4 + Enter */
            <Card className="space-y-6">
              <div className="space-y-2">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    Question {currentIdx + 1} of {questions.length}
                  </span>
                  <span className="hidden sm:inline">
                    Shortcuts: keys 1–4 to answer · Enter to continue
                  </span>
                </div>
                <div
                  className="h-3 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--surface-alt)' }}
                  role="progressbar"
                  aria-valuenow={Math.round(((currentIdx + (currentFeedback ? 1 : 0)) / questions.length) * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${((currentIdx + (currentFeedback ? 1 : 0)) / questions.length) * 100}%`,
                      backgroundColor: 'var(--primary)',
                    }}
                  />
                </div>
              </div>

              {questions[currentIdx] && (
                <fieldset className="space-y-4">
                  <legend className="text-xl sm:text-2xl font-bold leading-snug">
                    {questions[currentIdx].question}
                  </legend>

                  <div className="grid gap-3">
                    {questions[currentIdx].options.map((opt, optIdx) => {
                      const picked = answers[currentIdx] === optIdx;
                      const isCorrectOpt = currentFeedback && currentFeedback.correctIndex === optIdx;
                      const isWrongPick = currentFeedback && picked && !currentFeedback.correct;

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={Boolean(currentFeedback) || checkingIdx !== null}
                          onClick={() => chooseOption(currentIdx, optIdx)}
                          aria-pressed={picked}
                          className={`w-full text-left p-4 rounded-xl border-2 text-base cursor-pointer transition-all flex items-center gap-3.5 ${
                            isCorrectOpt
                              ? 'ss-feedback-pop'
                              : isWrongPick
                              ? 'ss-feedback-nudge'
                              : 'hover:-translate-y-0.5'
                          }`}
                          style={{
                            backgroundColor: isCorrectOpt
                              ? 'var(--success-bg)'
                              : isWrongPick
                              ? 'var(--danger-bg)'
                              : picked
                              ? 'var(--accent-soft)'
                              : 'var(--surface-alt)',
                            borderColor: isCorrectOpt
                              ? 'var(--success)'
                              : isWrongPick
                              ? 'var(--danger)'
                              : picked
                              ? 'var(--accent)'
                              : 'var(--border)',
                            fontWeight: picked || isCorrectOpt ? 700 : 500,
                          }}
                        >
                          <span
                            className="w-8 h-8 rounded-full shrink-0 text-xs font-extrabold flex items-center justify-center border-2"
                            style={{
                              borderColor: isCorrectOpt
                                ? 'var(--success)'
                                : isWrongPick
                                ? 'var(--danger)'
                                : 'var(--border)',
                              backgroundColor: 'var(--surface)',
                            }}
                          >
                            {isCorrectOpt ? '✓' : isWrongPick ? '✕' : optIdx + 1}
                          </span>
                          <span className="flex-1">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              {/* Instant kind feedback + explanation */}
              {currentFeedback && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-4 rounded-xl border-2 space-y-1 ss-feedback-pop"
                  style={{
                    backgroundColor: currentFeedback.correct
                      ? 'var(--success-bg)'
                      : 'var(--warning-bg)',
                    borderColor: currentFeedback.correct
                      ? 'var(--success)'
                      : 'var(--warning)',
                    color: currentFeedback.correct
                      ? 'var(--success)'
                      : 'var(--warning)',
                  }}
                >
                  <p className="font-extrabold text-base">
                    {currentFeedback.correct
                      ? `✓ ${getCorrectPraise(theme)}`
                      : getWrongEncouragement(theme)}
                  </p>
                  <p className="text-sm sm:text-base opacity-95">
                    {currentFeedback.explanation}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <Button
                  variant="secondary"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                >
                  ← Previous
                </Button>

                {currentIdx < questions.length - 1 ? (
                  <Button
                    size="lg"
                    disabled={!currentFeedback}
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  >
                    Next question →
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    disabled={submitting || !allAnswered}
                    onClick={handleSubmit}
                  >
                    {submitting ? 'Finishing…' : 'See results →'}
                  </Button>
                )}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* RESULTS SCREEN */}
      {result && (
        <div className="space-y-6 ss-step-enter" aria-live="polite">
          <Card className="text-center space-y-5 py-8">
            <div className="flex justify-center">
              <ProgressRing
                value={Math.round(result.score * 100)}
                size={112}
                strokeWidth={10}
                label={`${Math.round(result.score * 100)}%`}
              />
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl font-bold">
                {result.correctCount} of {result.totalQuestions} correct
              </h1>
              <p className="text-sm sm:text-base max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                {result.status === 'mastered'
                  ? theme.words.masteredPraise
                  : result.status === 'weak'
                  ? theme.words.weakPraise
                  : theme.words.learningPraise}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <StatusBadge status={result.status} />
              <Badge tone="neutral">Next difficulty: {result.nextDifficulty}</Badge>
            </div>

            <MasteryChangeBar
              oldMastery={result.oldMastery}
              newMastery={result.mastery}
              status={result.status}
            />

            {/* ONE clear primary next action */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
              {result.status === 'mastered' ? (
                <Link to={`/courses/${courseId}`}>
                  <Button size="lg">Back to map →</Button>
                </Link>
              ) : result.status === 'weak' ? (
                <Button size="lg" onClick={startPractice}>
                  {t('practiceAgain')} →
                </Button>
              ) : (
                <Link to={`/courses/${courseId}/progress`}>
                  <Button size="lg">{theme.icons.chart} View progress →</Button>
                </Link>
              )}

              <Link to={`/courses/${courseId}`}>
                <Button variant="ghost" size="sm">
                  {t('backToMap')}
                </Button>
              </Link>
              <Link to={`/courses/${courseId}/progress`}>
                <Button variant="ghost" size="sm">
                  {t('progressBtn')}
                </Button>
              </Link>
            </div>
          </Card>

          {result.suggestReplan && !replanResult && (
            <Card
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{
                backgroundColor: 'var(--warning-bg)',
                borderColor: 'var(--warning)',
                color: 'var(--warning)',
              }}
            >
              <div className="space-y-1">
                <h2 className="font-extrabold text-lg">
                  {theme.icons.replan} Update my plan
                </h2>
                <p className="text-sm">
                  Two recent {theme.words.topicPlural.toLowerCase()} needed extra practice (or a few planned days passed). We can insert focused remedial practice and re-check your timeline.
                </p>
              </div>
              <Button disabled={replanning} onClick={handleReplan} className="shrink-0">
                {replanning ? 'Updating…' : t('updatePlanBtn')}
              </Button>
            </Card>
          )}

          {replanResult && (
            <Card
              className="space-y-2 text-sm"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
              }}
            >
              <h2 className="font-extrabold text-base">Plan updated!</h2>
              <p>{replanResult.changeSummary}</p>
              {replanResult.addedTopics?.length > 0 && (
                <ul className="list-disc pl-5">
                  {replanResult.addedTopics.map((tp) => (
                    <li key={tp.id}>
                      Added remedial {theme.words.topic.toLowerCase()}:{' '}
                      <strong>{tp.title}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
