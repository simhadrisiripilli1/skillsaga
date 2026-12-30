import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, getApiErrorMessage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useT } from '../i18n/index.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  PageSkeleton,
  ProgressRing,
  useToast,
} from '../components/ui/index.js';

// X percentages create a winding left -> center -> right -> center path.
const X_PATTERN = [24, 52, 76, 48];
const ROW_STEP = 112;
const TOP_PAD = 56;

function buildPathD(points) {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const midY = (prev.y + curr.y) / 2;
    d += ` C ${prev.x} ${midY}, ${curr.x} ${midY}, ${curr.x} ${curr.y}`;
  }
  return d;
}

export function ChapterMap() {
  const { courseId } = useParams();
  const { theme } = useAuth();
  const t = useT();
  const { showToast } = useToast();

  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [replanning, setReplanning] = useState(false);
  const [replanNote, setReplanNote] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/courses/${courseId}`);
      const loaded = res.data.course;
      setCourse(loaded);
      // Pre-select the first unfinished topic so the detail card feels alive immediately.
      const all = loaded.chapters.flatMap((ch) =>
        ch.topics.map((tp) => ({ ...tp, chapterTitle: ch.title }))
      );
      const firstActive =
        all.find((tp) => tp.progress?.status === 'weak') ||
        all.find((tp) => tp.progress?.status === 'learning') ||
        all.find((tp) => tp.progress?.status !== 'mastered') ||
        all[0] ||
        null;
      setSelectedTopic(firstActive);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load course map.'));
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleReplan() {
    setReplanning(true);
    setReplanNote('');
    setError('');
    try {
      const res = await api.post(`/courses/${courseId}/replan`);
      setCourse(res.data.course);
      setReplanNote(res.data.changeSummary);
      showToast('Your plan has been updated.', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not re-plan right now.'));
    } finally {
      setReplanning(false);
    }
  }

  if (loading) return <PageSkeleton label="Loading map…" />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            to="/dashboard"
            className="text-xs font-bold underline"
            style={{ color: 'var(--accent)' }}
          >
            ← {t('navDashboard')}
          </Link>
          <h1 className="text-3xl sm:text-4xl font-bold">{course?.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {course?.status && <StatusBadge status={course.status} />}
            <Badge tone="neutral">
              {theme.words.chapter} / {theme.words.topic} map
            </Badge>
            {course?.deadline_date && (
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Deadline: {String(course.deadline_date).slice(0, 10)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={handleReplan} disabled={replanning}>
            {theme.icons.replan} {replanning ? 'Updating…' : t('updatePlanBtn')}
          </Button>
          <Link to={`/courses/${courseId}/progress`}>
            <Button>
              {theme.icons.chart} {t('progressBtn')}
            </Button>
          </Link>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {replanNote && (
        <div
          role="status"
          aria-live="polite"
          className="p-4 rounded-xl border-2 text-sm"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            color: 'var(--text)',
          }}
        >
          <strong>Plan updated:</strong> {replanNote}
        </div>
      )}

      {course?.feasibility && (
        <div
          className="p-3.5 rounded-xl border text-sm"
          style={{
            backgroundColor: course.feasibility.realistic
              ? 'var(--success-bg)'
              : 'var(--warning-bg)',
            color: course.feasibility.realistic ? 'var(--success)' : 'var(--warning)',
            borderColor: 'currentColor',
          }}
        >
          <strong>{course.feasibility.realistic ? 'Timeline note: ' : 'Honest heads-up: '}</strong>
          {course.feasibility.note}
        </div>
      )}

      {/* Map + Sticky Topic Detail Card */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-6">
          {course?.chapters?.map((ch, chIdx) => {
            const topics = ch.topics || [];
            const svgWidth = 400;
            const svgHeight = Math.max(150, TOP_PAD * 2 + (topics.length - 1) * ROW_STEP);

            const points = topics.map((topic, idx) => ({
              topic,
              idx,
              xPct: X_PATTERN[idx % X_PATTERN.length],
              x: (X_PATTERN[idx % X_PATTERN.length] / 100) * svgWidth,
              y: TOP_PAD + idx * ROW_STEP,
            }));

            const pathD = buildPathD(points);

            return (
              <Card key={ch.id} className="space-y-4">
                {/* Chapter zone header */}
                <div
                  className="flex items-center gap-3 pb-3 border-b"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Avatar character={ch.guide_character} size="md" />
                  <div className="min-w-0 flex-1">
                    <p
                      className="ss-eyebrow font-extrabold"
                      style={{ color: 'var(--primary)', letterSpacing: 'var(--tracking-label)' }}
                    >
                      {theme.icons.chapter} {theme.words.chapter} {chIdx + 1} · {ch.guide_character?.name}
                    </p>
                    <h2 className="text-xl font-bold truncate">{ch.title}</h2>
                  </div>
                </div>

                {/* Winding path stage */}
                <div className="relative w-full" style={{ height: svgHeight }}>
                  <svg
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    aria-hidden="true"
                  >
                    <path
                      d={pathD}
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray="10 10"
                      opacity="0.55"
                    />
                  </svg>

                  {points.map(({ topic, idx, xPct, y }) => {
                    const status = topic.progress?.status || 'not_started';
                    const isSelected = selectedTopic?.id === topic.id;

                    const nodeBg =
                      status === 'mastered'
                        ? 'var(--success)'
                        : status === 'weak'
                        ? 'var(--warning-bg)'
                        : status === 'learning'
                        ? 'var(--accent-soft)'
                        : 'var(--surface-alt)';

                    const nodeColor =
                      status === 'mastered'
                        ? '#ffffff'
                        : status === 'weak'
                        ? 'var(--warning)'
                        : status === 'learning'
                        ? 'var(--accent)'
                        : 'var(--text-muted)';

                    const nodeBorder =
                      status === 'weak'
                        ? 'var(--warning)'
                        : status === 'learning'
                        ? 'var(--accent)'
                        : status === 'mastered'
                        ? 'var(--success)'
                        : 'var(--border)';

                    const nodeGlyph =
                      status === 'mastered'
                        ? '✓'
                        : status === 'weak'
                        ? '!'
                        : status === 'learning'
                        ? idx + 1
                        : '🔒';

                    return (
                      <div
                        key={topic.id}
                        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5"
                        style={{ left: `${xPct}%`, top: y }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTopic({ ...topic, chapterTitle: ch.title })
                          }
                          onMouseEnter={() =>
                            setSelectedTopic({ ...topic, chapterTitle: ch.title })
                          }
                          onFocus={() =>
                            setSelectedTopic({ ...topic, chapterTitle: ch.title })
                          }
                          aria-label={`${theme.words.topic} ${idx + 1}: ${topic.title}, status ${status}`}
                          aria-pressed={isSelected}
                          className={`w-14 h-14 rounded-full flex items-center justify-center font-extrabold text-lg cursor-pointer transition-transform ${
                            status === 'learning' ? 'ss-node-pulse' : ''
                          } ${isSelected ? 'scale-110' : 'hover:scale-105'}`}
                          style={{
                            backgroundColor: nodeBg,
                            color: nodeColor,
                            border: `3px solid ${nodeBorder}`,
                            boxShadow: isSelected
                              ? '0 0 0 4px color-mix(in srgb, var(--primary) 35%, transparent)'
                              : 'var(--shadow-btn)',
                            fontFamily: 'var(--font-display)',
                          }}
                        >
                          {nodeGlyph}
                        </button>

                        <div className="flex flex-col items-center gap-0.5 max-w-[140px] text-center">
                          <span
                            className="text-[11px] font-extrabold leading-tight px-2 py-0.5 rounded-md"
                            style={{
                              backgroundColor: 'var(--surface)',
                              color: 'var(--text)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            {theme.words.topic} {idx + 1}:{' '}
                            {topic.title.length > 22
                              ? `${topic.title.slice(0, 22)}…`
                              : topic.title}
                          </span>
                          <div className="flex flex-wrap justify-center gap-1">
                            {status === 'weak' && (
                              <span
                                className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: 'var(--warning)',
                                  color: '#ffffff',
                                }}
                              >
                                practise
                              </span>
                            )}
                            {topic.is_remedial && (
                              <span
                                className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: 'var(--primary)',
                                  color: 'var(--primary-text)',
                                }}
                              >
                                remedial
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>

        {/* Selected topic inspector card */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          {selectedTopic ? (
            <Card className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
                    {selectedTopic.chapterTitle}
                  </p>
                  <h2 className="text-2xl font-bold leading-tight">
                    {selectedTopic.title}
                  </h2>
                </div>
                <ProgressRing
                  value={Math.round((selectedTopic.progress?.mastery || 0) * 100)}
                  size={58}
                  strokeWidth={6}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selectedTopic.progress?.status || 'not_started'} />
                <Badge tone="accent">
                  {selectedTopic.check_type === 'checklist' ? 'Checklist' : 'Quiz'}
                </Badge>
                {selectedTopic.is_remedial && (
                  <Badge tone="warning">Remedial</Badge>
                )}
              </div>

              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {selectedTopic.summary}
              </p>

              {/* Tutor profile */}
              <div
                className="p-3.5 rounded-xl border flex items-start gap-3"
                style={{
                  backgroundColor: 'var(--surface-alt)',
                  borderColor: 'var(--border)',
                }}
              >
                <Avatar character={selectedTopic.character} size="md" />
                <div className="min-w-0 space-y-0.5">
                  <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--accent)' }}>
                    {theme.words.tutor}
                  </p>
                  <p className="font-bold text-sm">{selectedTopic.character?.name}</p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {selectedTopic.character?.personality}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <Link
                  to={`/courses/${courseId}/topics/${selectedTopic.id}`}
                  className="flex-1"
                >
                  <Button size="lg" className="w-full">
                    {selectedTopic.progress?.status === 'mastered'
                      ? 'Review lesson'
                      : 'Start lesson'}{' '}
                    →
                  </Button>
                </Link>
                {selectedTopic.progress?.status === 'weak' && (
                  <Link
                    to={`/courses/${courseId}/topics/${selectedTopic.id}/practice`}
                  >
                    <Button variant="secondary" size="lg">
                      Practise
                    </Button>
                  </Link>
                )}
              </div>
            </Card>
          ) : (
            <Card>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Hover or tap any node on the path to inspect the tutor and start the{' '}
                {theme.words.topic.toLowerCase()}.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
