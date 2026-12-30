import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getApiErrorMessage } from '../lib/api.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { ConceptMapViewer } from '../components/ConceptMapViewer.jsx';
import { CartoonVideoPlayer } from '../components/CartoonVideoPlayer.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  Badge,
  Button,
  Card,
  PageSkeleton,
  ProgressRing,
  useToast,
} from '../components/ui/index.js';

export function DocumentWorkspace() {
  const { documentId } = useParams();
  const { language } = useAuth();
  const { showToast } = useToast();

  const [doc, setDoc] = useState(null);
  const [explanations, setExplanations] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [concepts, setConcepts] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tab, setTab] = useState('text'); // text | explain | visual | quiz | revision
  const [busyAction, setBusyAction] = useState('');

  // Text editor state
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');

  // Explain state
  const [selectedTopicId, setSelectedTopicId] = useState('');

  // Quiz builder & active runner state
  const [quizTopicId, setQuizTopicId] = useState('');
  const [quizDifficulty, setQuizDifficulty] = useState('medium');
  const [quizCount, setQuizCount] = useState(5);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [qIdx, setQIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/documents/${documentId}`);
      const d = res.data.document;
      setDoc(d);
      setEditTitle(d.title);
      setEditText(d.extracted_text || '');
      setExplanations(res.data.explanations || []);
      setQuizzes(res.data.quizzes || []);
      setConcepts(res.data.concepts || []);
      setActivity(res.data.activity || []);
      if (Array.isArray(d.topics) && d.topics.length > 0 && !selectedTopicId) {
        setSelectedTopicId(d.topics[0].id);
      }
      if (Array.isArray(d.topics) && d.topics.length > 0 && tab === 'text' && !d.is_unreadable) {
        setTab('explain');
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load study document.'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveExtractedText(e) {
    e.preventDefault();
    if (!editText.trim()) return;
    setBusyAction('save_text');
    setError('');
    try {
      const res = await api.put(`/documents/${documentId}/text`, {
        title: editTitle.trim(),
        extracted_text: editText.trim(),
      });
      setDoc(res.data.document);
      showToast('Extracted text saved.', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save text.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleAnalyzeTopics() {
    setBusyAction('topics');
    setError('');
    try {
      const res = await api.post(`/documents/${documentId}/analyze-topics`);
      setDoc(res.data.document);
      setEditTitle(res.data.document.title);
      if (res.data.topics?.length > 0) {
        setSelectedTopicId(res.data.topics[0].id);
      }
      setTab('explain');
      showToast(`Identified ${res.data.topics.length} topics!`, 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not analyze topics.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleExplain(topicId, regenerate = false) {
    if (!topicId) return;
    setSelectedTopicId(topicId);
    setTab('explain');
    setBusyAction('explain');
    setError('');
    try {
      const res = await api.post(`/documents/${documentId}/explain`, {
        topicId,
        regenerate,
      });
      setExplanations((prev) => [
        res.data.explanation,
        ...prev.filter((ex) => ex.topic_id !== topicId),
      ]);
      showToast(regenerate ? 'Explanation regenerated!' : 'Explanation ready!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate explanation.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleGenerateVisual(regenerate = false) {
    setTab('visual');
    setBusyAction('visual');
    setError('');
    try {
      const res = await api.post(`/documents/${documentId}/visual`, { regenerate });
      setDoc((prev) => ({ ...prev, visual_map: res.data.visualMap }));
      showToast('Visual learning map ready!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate visual map.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleGenerateQuiz(opts = {}) {
    setBusyAction('quiz_gen');
    setError('');
    setQuizResult(null);
    setQuizAnswers({});
    setQIdx(0);
    try {
      const res = await api.post(`/documents/${documentId}/quizzes`, {
        topicId: opts.topicId !== undefined ? opts.topicId : quizTopicId || null,
        difficulty: opts.difficulty || quizDifficulty,
        count: opts.count || quizCount,
      });
      const q = res.data.quiz;
      setActiveQuiz(q);
      setQuizzes((prev) => [q, ...prev]);
      setTab('quiz');
      showToast('Quiz ready!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate quiz.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleSubmitQuiz() {
    if (!activeQuiz) return;
    const total = activeQuiz.questions.length;
    const arr = Array.from({ length: total }, (_, i) => quizAnswers[i]);
    if (arr.some((v) => v === undefined)) {
      setError('Please answer every question before submitting.');
      return;
    }
    setBusyAction('quiz_submit');
    setError('');
    try {
      const res = await api.post(`/documents/quizzes/${activeQuiz.id}/submit`, {
        answers: arr,
      });
      setQuizResult(res.data);
      setActiveQuiz(res.data.quiz);
      setConcepts(res.data.concepts || []);
      setQuizzes((prev) =>
        prev.map((q) => (q.id === res.data.quiz.id ? res.data.quiz : q))
      );
      showToast(`Quiz scored: ${res.data.scorePercent}%`, 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not submit quiz.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleRetryQuiz(quizId) {
    setBusyAction('quiz_gen');
    setError('');
    setQuizResult(null);
    setQuizAnswers({});
    setQIdx(0);
    try {
      const res = await api.post(`/documents/quizzes/${quizId}/retry`);
      setActiveQuiz(res.data.quiz);
      setQuizzes((prev) => [res.data.quiz, ...prev]);
      setTab('quiz');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not retry quiz.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleGenerateRevision() {
    setBusyAction('revision');
    setError('');
    try {
      const res = await api.post(`/documents/${documentId}/revision`, {
        regenerate: true,
      });
      setDoc((prev) => ({ ...prev, revision_plan: res.data.revisionPlan }));
      showToast('Personalized revision plan updated!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate revision plan.'));
    } finally {
      setBusyAction('');
    }
  }

  async function handleGenerateVideo(regenerate = false) {
    setTab('video');
    if (doc?.cartoon_video && !regenerate) return;
    setBusyAction('video');
    setError('');
    try {
      const res = await api.post(`/documents/${documentId}/video`, { regenerate });
      setDoc((prev) => ({ ...prev, cartoon_video: res.data.video }));
      showToast(regenerate ? 'New cartoon video ready!' : 'Cartoon video ready!', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not generate cartoon video.'));
    } finally {
      setBusyAction('');
    }
  }

  if (loading) return <PageSkeleton label="Loading document workspace…" />;

  const topics = Array.isArray(doc?.topics) ? doc.topics : [];
  const activeExplanation = explanations.find((ex) => ex.topic_id === selectedTopicId) || null;
  const weakConcepts = concepts.filter((c) => c.status === 'weak');
  const strongConcepts = concepts.filter((c) => c.status === 'strong');
  const learningConcepts = concepts.filter((c) => c.status === 'learning');

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <Link to="/library" className="text-xs font-bold underline" style={{ color: 'var(--accent)' }}>
            ← Back to Library
          </Link>
          <h1 className="text-2xl sm:text-4xl font-bold break-words">{doc?.title}</h1>
          <div className="flex flex-wrap gap-2">
            <Badge tone={doc?.file_type === 'pdf' ? 'accent' : 'primary'}>
              {doc?.file_type?.toUpperCase()}
            </Badge>
            <Badge tone="neutral">
              {doc?.page_count} {doc?.page_count === 1 ? 'page' : 'pages'}
            </Badge>
            <Badge tone="neutral">
              {doc?.extraction_method === 'gemini-ocr' ? 'Gemini OCR' : 'PDF text'}
            </Badge>
            {weakConcepts.length > 0 && (
              <Badge tone="warning">{weakConcepts.length} weak concepts</Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => handleAnalyzeTopics()}
            disabled={Boolean(busyAction)}
          >
            {busyAction === 'topics' ? 'Analyzing…' : topics.length ? '↻ Re-analyze topics' : 'Identify topics'}
          </Button>
          <Button
            size="sm"
            onClick={() => handleGenerateVisual(false)}
            disabled={Boolean(busyAction)}
          >
            🗺️ Visual map
          </Button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadAll} />

      {doc?.is_unreadable && (
        <Card
          style={{
            backgroundColor: 'var(--warning-bg)',
            color: 'var(--warning)',
            borderColor: 'var(--warning)',
          }}
        >
          <p className="font-bold text-sm">
            ⚠ This file looked unreadable or blank. You can type or paste the study text below and save it to unlock explanations, visual maps, and quizzes.
          </p>
        </Card>
      )}

      {/* Connected workflow tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Study workspace sections">
        {[
          { id: 'text', label: '1. Extracted text' },
          { id: 'explain', label: `2. Explanations (${topics.length})` },
          { id: 'visual', label: '3. Visual map' },
          { id: 'quiz', label: `4. Quizzes (${quizzes.length})` },
          { id: 'revision', label: `5. Revision${weakConcepts.length ? ` (${weakConcepts.length})` : ''}` },
          { id: 'video', label: '6. Cartoon video' },
        ].map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'primary' : 'secondary'}
            size="sm"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {/* TAB 1: EXTRACTED TEXT */}
      {tab === 'text' && (
        <Card className="space-y-4">
          <form onSubmit={saveExtractedText} className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="doc-title-input" className="text-xs font-bold block">
                Document title
              </label>
              <input
                id="doc-title-input"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="ss-input w-full px-3.5 py-2 text-sm font-bold"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="doc-text-area" className="text-xs font-bold block">
                Extracted text (editable — keep [Page N] markers for page citations)
              </label>
              <textarea
                id="doc-text-area"
                rows={12}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="ss-input w-full p-3.5 text-sm leading-relaxed font-mono"
                placeholder="Paste or edit extracted study text here…"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <Button
                type="submit"
                variant="secondary"
                disabled={busyAction === 'save_text' || !editText.trim()}
              >
                {busyAction === 'save_text' ? 'Saving…' : 'Save edited text'}
              </Button>
              <Button
                type="button"
                disabled={busyAction === 'topics' || editText.trim().length < 20}
                onClick={handleAnalyzeTopics}
              >
                {busyAction === 'topics' ? 'Identifying topics…' : 'Identify topics →'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* TAB 2: AI EXPLANATIONS */}
      {tab === 'explain' && (
        <div className="space-y-4">
          {topics.length === 0 ? (
            <Card className="py-10 text-center space-y-3">
              <p className="font-bold">No topics identified yet</p>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Analyze the extracted text to break it into grounded topics and subtopics.
              </p>
              <Button onClick={handleAnalyzeTopics} disabled={busyAction === 'topics'}>
                {busyAction === 'topics' ? 'Analyzing…' : 'Identify topics now'}
              </Button>
            </Card>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12 items-start">
              <Card className="lg:col-span-4 space-y-3">
                <h2 className="font-bold text-base">Topics &amp; subtopics</h2>
                <ul className="space-y-2">
                  {topics.map((tp) => {
                    const active = selectedTopicId === tp.id;
                    const hasExp = explanations.some((e) => e.topic_id === tp.id);
                    return (
                      <li key={tp.id}>
                        <button
                          type="button"
                          onClick={() => handleExplain(tp.id, false)}
                          className="w-full text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-alt)',
                            borderColor: active ? 'var(--accent)' : 'var(--border)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm">{tp.title}</span>
                            {hasExp && <span className="text-xs font-bold" style={{ color: 'var(--success)' }}>✓</span>}
                          </div>
                          {tp.pages?.length > 0 && (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Pages: {tp.pages.join(', ')}
                            </p>
                          )}
                          {tp.subtopics?.length > 0 && (
                            <p className="text-[11px] line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                              {tp.subtopics.join(' · ')}
                            </p>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>

              <div className="lg:col-span-8 space-y-4">
                {busyAction === 'explain' ? (
                  <PageSkeleton label="Generating grounded explanation…" />
                ) : activeExplanation ? (
                  <Card className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-2xl font-bold">{activeExplanation.topic_title}</h2>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleGenerateVisual(false)}
                        >
                          Switch to visual
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleExplain(activeExplanation.topic_id, true)}
                        >
                          ↻ Regenerate
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="font-bold text-base">Simple explanation</h3>
                      <p className="text-sm sm:text-base whitespace-pre-line leading-relaxed">
                        {activeExplanation.content.simpleExplanation}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="font-bold text-base">Step-by-step</h3>
                      <ol className="space-y-2">
                        {activeExplanation.content.stepByStep?.map((s, idx) => (
                          <li
                            key={idx}
                            className="p-3 rounded-xl border text-sm"
                            style={{ backgroundColor: 'var(--surface-alt)', borderColor: 'var(--border)' }}
                          >
                            <strong>
                              {idx + 1}. {s.title}:
                            </strong>{' '}
                            {s.detail}
                          </li>
                        ))}
                      </ol>
                    </div>

                    {activeExplanation.content.examplesAndAnalogies?.length > 0 && (
                      <div className="space-y-1.5">
                        <h3 className="font-bold text-base">Examples &amp; analogies</h3>
                        <ul className="list-disc pl-5 text-sm space-y-1">
                          {activeExplanation.content.examplesAndAnalogies.map((ex, i) => (
                            <li key={i}>{ex}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeExplanation.content.keyTerms?.length > 0 && (
                      <div className="space-y-1.5">
                        <h3 className="font-bold text-base">Key terms</h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {activeExplanation.content.keyTerms.map((kt, i) => (
                            <div
                              key={i}
                              className="p-2.5 rounded-lg border text-xs"
                              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-alt)' }}
                            >
                              <strong>{kt.term}:</strong> {kt.meaning}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeExplanation.content.sourcePassages?.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="font-bold text-base">Supporting source passages</h3>
                        {activeExplanation.content.sourcePassages.map((sp, i) => (
                          <blockquote
                            key={i}
                            className="p-3 rounded-lg border-l-4 text-xs sm:text-sm italic"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              borderLeftColor: 'var(--accent)',
                            }}
                          >
                            “{sp.quote}”
                            {sp.page && (
                              <span className="not-italic font-bold ml-2">
                                [Page {sp.page}]
                              </span>
                            )}
                          </blockquote>
                        ))}
                      </div>
                    )}

                    {activeExplanation.content.unsupportedNotes?.length > 0 && (
                      <div
                        role="note"
                        className="p-3.5 rounded-xl border text-xs sm:text-sm"
                        style={{
                          backgroundColor: 'var(--warning-bg)',
                          borderColor: 'var(--warning)',
                          color: 'var(--warning)',
                        }}
                      >
                        <strong className="block mb-1">Not covered clearly in the document:</strong>
                        <ul className="list-disc pl-5 space-y-0.5">
                          {activeExplanation.content.unsupportedNotes.map((n, i) => (
                            <li key={i}>{n}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                      <Button
                        size="sm"
                        onClick={() => handleGenerateQuiz({ topicId: activeExplanation.topic_id })}
                      >
                        Quiz this topic →
                      </Button>
                    </div>
                  </Card>
                ) : (
                  <Card className="py-10 text-center space-y-3">
                    <p className="font-bold">Pick a topic on the left</p>
                    <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                      Click any topic to generate a grounded explanation with source citations.
                    </p>
                  </Card>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: VISUAL LEARNING */}
      {tab === 'visual' && (
        <div className="space-y-4">
          {busyAction === 'visual' ? (
            <PageSkeleton label="Building concept map & visual scenes…" />
          ) : doc?.visual_map ? (
            <ConceptMapViewer
              visualMap={doc.visual_map}
              onRegenerate={() => handleGenerateVisual(true)}
              regenerating={busyAction === 'visual'}
            />
          ) : (
            <Card className="py-10 text-center space-y-3">
              <p className="text-3xl" aria-hidden="true">🗺️</p>
              <p className="font-bold text-lg">No concept map generated yet</p>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Build an interactive zoom-and-pan concept map, process flowchart, and visual scenes directly from your material.
              </p>
              <Button onClick={() => handleGenerateVisual(false)}>
                Generate visual learning map
              </Button>
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: QUIZZES */}
      {tab === 'quiz' && (
        <div className="space-y-5">
          {/* Quiz builder */}
          <Card className="space-y-4">
            <h2 className="text-lg font-bold">Generate a quiz from this document</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label htmlFor="quiz-topic-sel" className="text-xs font-bold block mb-1">
                  Topic
                </label>
                <select
                  id="quiz-topic-sel"
                  value={quizTopicId}
                  onChange={(e) => setQuizTopicId(e.target.value)}
                  className="ss-input w-full px-3 py-2 text-sm"
                >
                  <option value="">All topics (full document)</option>
                  {topics.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="quiz-diff-sel" className="text-xs font-bold block mb-1">
                  Difficulty
                </label>
                <select
                  id="quiz-diff-sel"
                  value={quizDifficulty}
                  onChange={(e) => setQuizDifficulty(e.target.value)}
                  className="ss-input w-full px-3 py-2 text-sm"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <label htmlFor="quiz-count-sel" className="text-xs font-bold block mb-1">
                  Questions
                </label>
                <select
                  id="quiz-count-sel"
                  value={quizCount}
                  onChange={(e) => setQuizCount(Number(e.target.value))}
                  className="ss-input w-full px-3 py-2 text-sm"
                >
                  {[3, 4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                disabled={busyAction === 'quiz_gen'}
                onClick={() => handleGenerateQuiz()}
              >
                {busyAction === 'quiz_gen' ? 'Generating quiz…' : 'Generate quiz →'}
              </Button>
            </div>
          </Card>

          {/* Active quiz runner */}
          {activeQuiz && !activeQuiz.submitted_at && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                <span>
                  {activeQuiz.topic_title} · Question {qIdx + 1} of {activeQuiz.questions.length}
                </span>
                <Badge tone="neutral">{activeQuiz.difficulty}</Badge>
              </div>

              <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-alt)' }}>
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${((qIdx + 1) / activeQuiz.questions.length) * 100}%`,
                    backgroundColor: 'var(--primary)',
                  }}
                />
              </div>

              {activeQuiz.questions[qIdx] && (
                <fieldset className="space-y-3">
                  <legend className="text-lg font-bold">
                    {activeQuiz.questions[qIdx].question}
                  </legend>
                  <div className="space-y-2">
                    {activeQuiz.questions[qIdx].options.map((opt, oi) => {
                      const picked = quizAnswers[qIdx] === oi;
                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() =>
                            setQuizAnswers((prev) => ({ ...prev, [qIdx]: oi }))
                          }
                          aria-pressed={picked}
                          className="w-full text-left p-3.5 rounded-xl border-2 text-sm cursor-pointer"
                          style={{
                            backgroundColor: picked ? 'var(--accent-soft)' : 'var(--surface-alt)',
                            borderColor: picked ? 'var(--accent)' : 'var(--border)',
                            fontWeight: picked ? 700 : 500,
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div className="flex flex-wrap justify-between gap-2">
                <Button
                  variant="secondary"
                  disabled={qIdx === 0}
                  onClick={() => setQIdx((i) => Math.max(0, i - 1))}
                >
                  ← Previous
                </Button>
                {qIdx < activeQuiz.questions.length - 1 ? (
                  <Button
                    disabled={quizAnswers[qIdx] === undefined}
                    onClick={() => setQIdx((i) => i + 1)}
                  >
                    Next →
                  </Button>
                ) : (
                  <Button
                    disabled={
                      busyAction === 'quiz_submit' ||
                      activeQuiz.questions.some((_, i) => quizAnswers[i] === undefined)
                    }
                    onClick={handleSubmitQuiz}
                  >
                    {busyAction === 'quiz_submit' ? 'Evaluating…' : 'Submit quiz'}
                  </Button>
                )}
              </div>
            </Card>
          )}

          {/* Quiz result review */}
          {(quizResult || activeQuiz?.submitted_at) && activeQuiz && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <ProgressRing
                    value={Math.round((activeQuiz.score || 0) * 100)}
                    size={76}
                    strokeWidth={7}
                  />
                  <div>
                    <h3 className="text-xl font-bold">
                      {activeQuiz.correct_count}/{activeQuiz.total_questions} correct (
                      {Math.round((activeQuiz.score || 0) * 100)}%)
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {activeQuiz.topic_title} · {activeQuiz.difficulty}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => handleRetryQuiz(activeQuiz.id)}>
                    ↻ Retry quiz
                  </Button>
                  <Button size="sm" onClick={() => setTab('revision')}>
                    Check weak concepts →
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                {activeQuiz.questions.map((q, idx) => {
                  const chosen = activeQuiz.answers?.[idx];
                  const ok = chosen === q.correctIndex;
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl border text-sm space-y-1"
                      style={{
                        backgroundColor: ok ? 'var(--success-bg)' : 'var(--danger-bg)',
                        borderColor: ok ? 'var(--success)' : 'var(--danger)',
                      }}
                    >
                      <p className="font-bold">
                        {ok ? '✓' : '✕'} Q{idx + 1}: {q.question}
                      </p>
                      <p className="text-xs">
                        Concept: <strong>{q.concept}</strong>
                        {!ok && (
                          <>
                            {' '}· Correct answer: <strong>{q.options[q.correctIndex]}</strong>
                          </>
                        )}
                      </p>
                      <p className="text-xs opacity-90">{q.explanation}</p>
                      {q.sourcePage && (
                        <p className="text-[11px] opacity-80">
                          Source: Page {q.sourcePage}
                          {q.sourceQuote ? ` — “${q.sourceQuote}”` : ''}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Previous quizzes list */}
          {quizzes.length > 0 && (
            <Card className="space-y-3">
              <h3 className="font-bold text-base">Previous quizzes</h3>
              <ul className="space-y-2">
                {quizzes.map((qz) => (
                  <li
                    key={qz.id}
                    className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-sm"
                    style={{ backgroundColor: 'var(--surface-alt)', borderColor: 'var(--border)' }}
                  >
                    <div>
                      <span className="font-bold">{qz.topic_title}</span>{' '}
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        · {qz.difficulty} · {qz.total_questions} Qs
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {qz.submitted_at ? (
                        <Badge tone={(qz.score || 0) >= 0.8 ? 'success' : (qz.score || 0) < 0.6 ? 'warning' : 'accent'}>
                          {Math.round((qz.score || 0) * 100)}%
                        </Badge>
                      ) : (
                        <Badge tone="neutral">In progress</Badge>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setActiveQuiz(qz);
                          setQuizResult(null);
                          setQIdx(0);
                          setQuizAnswers({});
                        }}
                      >
                        {qz.submitted_at ? 'Review' : 'Continue'}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {/* TAB 5: WEAK CONCEPTS & PERSONALIZED REVISION */}
      {tab === 'revision' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-lg font-bold" style={{ color: 'var(--warning)' }}>
                ⚠ Weak concepts ({weakConcepts.length})
              </h2>
              {weakConcepts.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  No weak concepts detected yet. Complete a quiz to pinpoint learning gaps.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {weakConcepts.map((c) => (
                    <li
                      key={c.concept}
                      className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-sm"
                      style={{
                        backgroundColor: 'var(--warning-bg)',
                        borderColor: 'var(--warning)',
                      }}
                    >
                      <div>
                        <p className="font-bold">{c.concept}</p>
                        <p className="text-xs opacity-85">
                          {c.correct_count}/{c.total_count} correct ({Math.round(c.mastery * 100)}%)
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() =>
                          handleGenerateQuiz({
                            topicId: c.topic_id || null,
                            difficulty: 'easy',
                            count: 4,
                          })
                        }
                      >
                        Revise
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="text-lg font-bold" style={{ color: 'var(--success)' }}>
                ✓ Strong concepts ({strongConcepts.length})
              </h2>
              {strongConcepts.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  Score 80% or higher on concepts to see them mastered here.
                </p>
              ) : (
                <ul className="space-y-2">
                  {strongConcepts.map((c) => (
                    <li
                      key={c.concept}
                      className="p-3 rounded-xl border flex items-center justify-between gap-2 text-sm"
                      style={{ backgroundColor: 'var(--success-bg)', borderColor: 'var(--success)' }}
                    >
                      <span className="font-bold">{c.concept}</span>
                      <Badge tone="success">{Math.round(c.mastery * 100)}%</Badge>
                    </li>
                  ))}
                </ul>
              )}
              {learningConcepts.length > 0 && (
                <p className="text-xs pt-1" style={{ color: 'var(--text-muted)' }}>
                  In progress (60–79%): {learningConcepts.map((c) => c.concept).join(', ')}
                </p>
              )}
            </Card>
          </div>

          {/* Personalized revision plan */}
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Personalized revision plan</h2>
              <Button
                onClick={handleGenerateRevision}
                disabled={busyAction === 'revision'}
              >
                {busyAction === 'revision'
                  ? 'Updating plan…'
                  : doc?.revision_plan
                  ? '↻ Update revision plan'
                  : 'Generate revision plan'}
              </Button>
            </div>

            {doc?.revision_plan ? (
              <div className="space-y-4">
                <p className="text-sm sm:text-base">{doc.revision_plan.summary}</p>
                <div
                  className="p-3.5 rounded-xl border text-sm font-semibold"
                  style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
                >
                  Next step: {doc.revision_plan.nextStepAction}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {doc.revision_plan.recommendedTopics?.map((rt, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border space-y-2"
                      style={{ backgroundColor: 'var(--surface-alt)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-sm">{rt.title}</h3>
                        <Badge tone={rt.priority === 'high' ? 'warning' : 'neutral'}>
                          {rt.priority}
                        </Badge>
                      </div>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {rt.reason}
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          if (rt.recommendedMode === 'visual') handleGenerateVisual(false);
                          else if (rt.recommendedMode === 'quiz')
                            handleGenerateQuiz({ topicId: rt.topicId || null });
                          else if (rt.topicId) handleExplain(rt.topicId, false);
                          else setTab('explain');
                        }}
                      >
                        Open {rt.recommendedMode} →
                      </Button>
                    </div>
                  ))}
                </div>
                {doc.revision_plan.focusedPracticePrompts?.length > 0 && (
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-sm">Focused practice prompts</h3>
                    <ul className="list-disc pl-5 text-sm space-y-1">
                      {doc.revision_plan.focusedPracticePrompts.map((fp, i) => (
                        <li key={i}>{fp}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Generate a personalized revision plan grounded in your quiz scores and weak concepts.
              </p>
            )}
          </Card>
        </div>
      )}

      {/* TAB 6: CARTOON EXPLANATION VIDEO */}
      {tab === 'video' && (
        <div className="space-y-4">
          {busyAction === 'video' ? (
            <Card className="py-10 text-center space-y-2" role="status" aria-live="polite">
              <p className="text-3xl" aria-hidden="true">🎬</p>
              <p className="font-bold text-base">Directing your animated cartoon explanation…</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Turning your uploaded study material into a 5-scene narrated cartoon video.
              </p>
            </Card>
          ) : doc?.cartoon_video ? (
            <CartoonVideoPlayer
              video={doc.cartoon_video}
              language={language}
              onRegenerate={() => handleGenerateVideo(true)}
              regenerating={busyAction === 'video'}
            />
          ) : (
            <Card className="py-10 text-center space-y-3">
              <p className="text-4xl" aria-hidden="true">🎬</p>
              <h2 className="font-bold text-xl">Watch your notes as a cartoon video</h2>
              <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                Generates a 5-scene animated cartoon explainer grounded in your uploaded material, with voice narration, synced subtitles, and WebM download.
              </p>
              <Button size="lg" onClick={() => handleGenerateVideo(false)}>
                Generate cartoon video →
              </Button>
            </Card>
          )}
        </div>
      )}

      {/* Document learning activity */}
      {activity.length > 0 && (
        <Card className="space-y-2.5">
          <h2 className="text-base font-bold">Recent activity on this document</h2>
          <ul className="space-y-1.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            {activity.slice(0, 6).map((act) => (
              <li key={act.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>• {act.label}</span>
                <span>{new Date(act.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
