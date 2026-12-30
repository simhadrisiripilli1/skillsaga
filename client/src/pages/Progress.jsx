import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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
} from '../components/ui/index.js';

function statusColor(status, theme) {
  if (status === 'mastered') return theme.tokens['--success'];
  if (status === 'weak') return theme.tokens['--warning'];
  if (status === 'learning') return theme.tokens['--accent'];
  return theme.tokens['--text-muted'];
}

export function Progress() {
  const { courseId } = useParams();
  const { theme } = useAuth();
  const t = useT();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/courses/${courseId}/progress`);
      setData(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load progress report.'));
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageSkeleton label="Loading progress…" />;

  const barData = (data?.topics || []).map((tp) => ({
    name: tp.title.length > 16 ? `${tp.title.slice(0, 16)}…` : tp.title,
    fullTitle: tp.title,
    mastery: Math.round(tp.mastery * 100),
    status: tp.status,
  }));

  const chartColors = theme.chartColors;
  const hasAttempts = (data?.scoreHistory?.length || 0) > 0;
  const masteredCount = (data?.topics || []).filter((tp) => tp.status === 'mastered').length;
  const totalCount = data?.topics?.length || 0;
  const avgScore = hasAttempts
    ? Math.round(
        data.scoreHistory.reduce((sum, h) => sum + h.score, 0) / data.scoreHistory.length
      )
    : null;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to={`/courses/${courseId}`}
            className="text-xs font-bold underline"
            style={{ color: 'var(--accent)' }}
          >
            ← {t('backToMap')}
          </Link>
          <h1 className="text-3xl sm:text-4xl font-bold">
            {theme.icons.chart} {data?.courseTitle || t('progressBtn')}
          </h1>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {data && (
        <>
          {/* Top KPI row (no streak counters) */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="flex items-center gap-4">
              <ProgressRing value={data.completionPercent} size={72} strokeWidth={7} />
              <div>
                <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
                  {t('completion')}
                </p>
                <p className="text-lg font-bold">
                  {masteredCount} of {totalCount} mastered
                </p>
              </div>
            </Card>

            <Card className="flex flex-col justify-center space-y-1">
              <p className="ss-eyebrow font-extrabold" style={{ color: 'var(--text-muted)' }}>
                {t('daysLeft')}
              </p>
              <p className="text-3xl font-bold">
                {data.daysLeft === null ? 'Open pace' : `${Math.max(0, data.daysLeft)} days`}
              </p>
            </Card>

            <Card
              className="flex flex-col justify-center space-y-1.5"
              style={{
                backgroundColor: data.onTrack ? 'var(--success-bg)' : 'var(--warning-bg)',
                color: data.onTrack ? 'var(--success)' : 'var(--warning)',
                borderColor: 'currentColor',
              }}
            >
              <p className="ss-eyebrow font-extrabold opacity-85">Honest schedule check</p>
              <p className="text-2xl font-bold">
                {data.onTrack ? t('onTrack') : 'Off track'}
              </p>
            </Card>
          </div>

          {data.feasibility?.note && (
            <Card className="text-sm sm:text-base">
              <strong>Timeline note:</strong> {data.feasibility.note}
            </Card>
          )}

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">Score history</h2>
                {avgScore !== null && <Badge tone="accent">Average: {avgScore}%</Badge>}
              </div>

              {hasAttempts ? (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={data.scoreHistory}
                        margin={{ top: 8, right: 16, left: 6, bottom: 20 }}
                      >
                        <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                        <XAxis
                          dataKey="date"
                          tick={{ fill: chartColors.text, fontSize: 11 }}
                        >
                          <Label
                            value="Date"
                            position="insideBottom"
                            offset={-12}
                            fill={chartColors.text}
                            fontSize={12}
                          />
                        </XAxis>
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: chartColors.text, fontSize: 11 }}
                          unit="%"
                        >
                          <Label
                            value="Score (%)"
                            angle={-90}
                            position="insideLeft"
                            fill={chartColors.text}
                            fontSize={12}
                          />
                        </YAxis>
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="score"
                          name="Score (%)"
                          stroke={chartColors.line}
                          strokeWidth={3}
                          dot={{ r: 4, fill: chartColors.line }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Summary: {data.scoreHistory.length} submitted{' '}
                    {data.scoreHistory.length === 1 ? 'attempt' : 'attempts'}, latest score{' '}
                    {data.scoreHistory[data.scoreHistory.length - 1].score}% (average {avgScore}%).
                  </p>
                </>
              ) : (
                <div className="py-12 text-center space-y-2">
                  <p className="text-3xl" aria-hidden="true">
                    {theme.icons.chart}
                  </p>
                  <p className="font-bold text-sm">Complete a practice to see your progress</p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Each submitted quiz or checklist plots your real score here.
                  </p>
                </div>
              )}
            </Card>

            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  Mastery by {theme.words.topic.toLowerCase()}
                </h2>
                <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                  <span style={{ color: 'var(--success)' }}>● Mastered</span>
                  <span style={{ color: 'var(--accent)' }}>● Learning</span>
                  <span style={{ color: 'var(--warning)' }}>● Weak</span>
                </div>
              </div>

              {barData.length > 0 ? (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={barData}
                        margin={{ top: 8, right: 16, left: 6, bottom: 32 }}
                      >
                        <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: chartColors.text, fontSize: 10 }}
                          interval={0}
                          angle={-20}
                          textAnchor="end"
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fill: chartColors.text, fontSize: 11 }}
                          unit="%"
                        >
                          <Label
                            value="Mastery (%)"
                            angle={-90}
                            position="insideLeft"
                            fill={chartColors.text}
                            fontSize={12}
                          />
                        </YAxis>
                        <Tooltip />
                        <Bar dataKey="mastery" name="Mastery (%)" radius={[6, 6, 0, 0]}>
                          {barData.map((entry, idx) => (
                            <Cell key={idx} fill={statusColor(entry.status, theme)} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Summary: {masteredCount} mastered,{' '}
                    {data.topics.filter((tp) => tp.status === 'learning').length} in progress,{' '}
                    {data.weakTopics.length} weak out of {totalCount}{' '}
                    {theme.words.topicPlural.toLowerCase()}.
                  </p>
                </>
              ) : (
                <div className="py-12 text-center">
                  <p className="font-bold text-sm">Complete a practice to see your progress</p>
                </div>
              )}
            </Card>
          </div>

          {/* Weak topics list */}
          <Card className="space-y-4">
            <h2 className="text-lg font-bold">{t('weakTopicsTitle')}</h2>
            {data.weakTopics?.length > 0 ? (
              <ul className="space-y-3">
                {data.weakTopics.map((tp) => (
                  <li
                    key={tp.id}
                    className="p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--surface-alt)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-sm sm:text-base">{tp.title}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <StatusBadge status={tp.status} />
                        <span>Mastery: {Math.round(tp.mastery * 100)}%</span>
                        <span>Attempts: {tp.attempts}</span>
                      </div>
                    </div>
                    <Link to={`/courses/${courseId}/topics/${tp.id}/practice`}>
                      <Button size="sm">{t('practiceAgain')} →</Button>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                No weak {theme.words.topicPlural.toLowerCase()} right now. Keep learning at your own pace!
              </p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
