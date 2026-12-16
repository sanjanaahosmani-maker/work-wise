import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Loader2, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type { UserAnalyticsResponse, WorkspaceStats, WorkspaceView } from '../types';

interface OverviewPageProps {
  stats: WorkspaceStats;
  authToken?: string | null;
  onNavigate: (view: WorkspaceView) => void;
}

type TrendRange = 'weekly' | 'monthly';

export function OverviewPage({ stats, authToken, onNavigate }: OverviewPageProps) {
  const [activityRange, setActivityRange] = useState<TrendRange>('weekly');
  const [perfRange, setPerfRange] = useState<TrendRange>('weekly');
  const [analytics, setAnalytics] = useState<UserAnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState('');

  useEffect(() => {
    if (!authToken) {
      setAnalytics(null);
      return;
    }

    let cancelled = false;
    setAnalyticsLoading(true);
    setAnalyticsError('');

    apiRequest<{ success: boolean } & UserAnalyticsResponse>('/user/analytics', {}, authToken)
      .then((res) => {
        if (cancelled) return;
        setAnalytics({
          summary: res.summary,
          activityTrends: res.activityTrends,
          performanceTrends: res.performanceTrends,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setAnalyticsError(
          err instanceof Error ? err.message : 'Could not load activity analytics.'
        );
      })
      .finally(() => {
        if (!cancelled) setAnalyticsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authToken, stats.mockSessionsCompleted, stats.questionsPracticed]);

  const activityData =
    activityRange === 'weekly'
      ? analytics?.activityTrends.weekly ?? []
      : analytics?.activityTrends.monthly ?? [];

  const perfData =
    perfRange === 'weekly'
      ? analytics?.performanceTrends.weekly ?? []
      : analytics?.performanceTrends.monthly ?? [];

  const hasCommunicationData = perfData.some((p) => p.communicationScore !== null);
  const hasTechnicalData = perfData.some((p) => p.technicalScore !== null);

  const completedMocksCount =
    analytics?.summary.totalCompletedMocks ?? stats.mockSessionsCompleted;
  const practicedQuestionsCount =
    analytics?.summary.totalQuestionsAnswered ?? stats.questionsPracticed;
  const displayedMockScore =
    analytics?.summary.latestScore ?? stats.lastMockScore;

  const metricCards: Array<{
    label: string;
    value: string | number;
    caption: string;
    targetView: WorkspaceView;
  }> = [
    {
      label: 'Latest ATS Score',
      value: stats.lastAtsScore !== null ? `${stats.lastAtsScore}/100` : '—',
      caption: `${stats.atsChecksRun} ${stats.atsChecksRun === 1 ? 'check' : 'checks'} completed`,
      targetView: 'ats-checker',
    },
    {
      label: 'Questions Practiced',
      value: practicedQuestionsCount,
      caption: 'Completed across mocks & Q&A',
      targetView: 'mock-interview',
    },
    {
      label: 'Topics Mastered',
      value: stats.topicsStudied.length,
      caption: 'Tracked in Study Concepts',
      targetView: 'study-concepts',
    },
    {
      label: 'Latest Mock Score',
      value: displayedMockScore !== null ? `${displayedMockScore}%` : '—',
      caption: `${completedMocksCount} ${completedMocksCount === 1 ? 'session' : 'sessions'} completed`,
      targetView: 'mock-interview',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Primary Editorial Overview Banner */}
      <section className="bg-white border border-[#E8E8E5] rounded-[10px] p-6 sm:p-8 card-elevated">
        <div className="max-w-2xl">
          <h1
            className="text-xl sm:text-2xl font-semibold tracking-tight text-[#242424] mb-2.5 leading-snug"
            style={{ fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif', textWrap: 'balance' }}
          >
            Prepare for your next technical interview in one focused workspace
          </h1>
          <p className="text-sm text-[#737373] leading-relaxed mb-6">
            Refine your resume for ATS alignment, practice role-specific questions, and track real
            performance improvements across completed mock interviews.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('resume-builder')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#355C4D] hover:bg-[#2A4A3E] rounded-lg transition-colors whitespace-nowrap"
            >
              Build Resume
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('mock-interview')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#242424] bg-white border border-[#E8E8E5] hover:bg-[#FAFAF8] rounded-lg transition-colors whitespace-nowrap"
            >
              Start Mock Interview
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Readiness Metrics Row */}
      <section aria-label="Preparation summary">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {metricCards.map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.targetView)}
              className="group text-left bg-white border border-[#E8E8E5] rounded-lg p-5 card-elevated card-interactive hover:border-[#355C4D] focus-visible:outline-2 focus-visible:outline-[#355C4D]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#737373]">{card.label}</p>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-[#737373] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-semibold font-mono tabular-nums text-[#242424]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#737373]">{card.caption}</p>
            </button>
          ))}
        </div>
      </section>

      {analyticsError && (
        <div
          role="alert"
          className="px-4 py-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
        >
          {analyticsError}
        </div>
      )}

      {/* Practice Activity Trends (Actual Completed Sessions Only) */}
      <section
        aria-labelledby="practice-trends-heading"
        className="bg-white border border-[#E8E8E5] rounded-[10px] p-6 card-elevated"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="practice-trends-heading"
              className="text-base font-semibold text-[#242424]"
              style={{ fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif' }}
            >
              Practice Activity Trends
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Completed mock interviews and answered questions over time
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#737373]">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#355C4D] shrink-0" aria-hidden="true" />
                Questions Answered
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#9EB3AA] shrink-0" aria-hidden="true" />
                Completed Mocks
              </span>
            </div>
            <div
              role="group"
              aria-label="Activity timeframe"
              className="inline-flex rounded-lg border border-[#E8E8E5] bg-[#FAFAF8] p-0.5 text-xs"
            >
              {(['weekly', 'monthly'] as const).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setActivityRange(range)}
                  aria-pressed={activityRange === range}
                  className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors ${
                    activityRange === range
                      ? 'bg-white text-[#242424] border border-[#E8E8E5]'
                      : 'text-[#737373] hover:text-[#242424]'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>
        </div>

        {analyticsLoading && !analytics ? (
          <div className="h-64 flex items-center justify-center gap-2 text-xs text-[#737373]">
            <Loader2 className="h-4 w-4 animate-spin text-[#355C4D]" aria-hidden="true" />
            Loading completed activity...
          </div>
        ) : activityData.length === 0 ? (
          <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-[#E8E8E5] rounded-lg px-4">
            <p className="text-sm font-medium text-[#242424]">No completed practice activity yet</p>
            <p className="text-xs text-[#737373] mt-1 max-w-md">
              Finish a text or voice mock interview to see your real weekly and monthly practice
              frequency here.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('mock-interview')}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#355C4D] hover:bg-[#2A4A3E] rounded-lg transition-colors"
            >
              Start Mock Interview
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div
            role="img"
            aria-label="Bar chart of completed questions answered and mock sessions"
            className="h-64 w-full min-w-0"
          >
            <ResponsiveContainer width="100%" height={256}>
              <BarChart
                data={activityData}
                barGap={6}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(115, 115, 115, 0.16)"
                />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 12, fill: '#737373' }}
                  axisLine={{ stroke: 'rgba(115, 115, 115, 0.25)' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#737373' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(53, 92, 77, 0.06)' }}
                  contentStyle={{
                    backgroundColor: '#242424',
                    color: '#FAFAF8',
                    borderColor: '#355C4D',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(34, 34, 34, 0.12)',
                  }}
                />
                <Bar
                  dataKey="questionsPracticed"
                  name="Questions Answered"
                  fill="#355C4D"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={34}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="mockSessionsCompleted"
                  name="Completed Mocks"
                  fill="#9EB3AA"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={34}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Performance Trend Graph (Directly Below Practice Activity Trends) */}
      <section
        aria-labelledby="performance-trends-heading"
        className="bg-white border border-[#E8E8E5] rounded-[10px] p-6 card-elevated space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2
              id="performance-trends-heading"
              className="text-base font-semibold text-[#242424]"
              style={{ fontFamily: '"Plus Jakarta Sans", "Inter", sans-serif' }}
            >
              Performance Trends
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Actual interview score progression across completed mock sessions
            </p>
          </div>

          <div
            role="group"
            aria-label="Performance timeframe"
            className="inline-flex rounded-lg border border-[#E8E8E5] bg-[#FAFAF8] p-0.5 text-xs"
          >
            {(['weekly', 'monthly'] as const).map((range) => (
              <button
                key={range}
                type="button"
                onClick={() => setPerfRange(range)}
                aria-pressed={perfRange === range}
                className={`px-2.5 py-1 rounded-md font-medium capitalize transition-colors ${
                  perfRange === range
                    ? 'bg-white text-[#242424] border border-[#E8E8E5]'
                    : 'text-[#737373] hover:text-[#242424]'
                }`}
              >
                {range}
              </button>
            ))}
          </div>
        </div>

        {/* Real Performance Summary Strip */}
        {analytics && analytics.summary.totalCompletedMocks > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-lg border border-[#E8E8E5] bg-[#FAFAF8] px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-[#737373]">Average Mock Score</p>
              <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#242424]">
                {analytics.summary.averageMockScore !== null
                  ? `${analytics.summary.averageMockScore}%`
                  : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-[#E8E8E5] bg-[#FAFAF8] px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-[#737373]">Communication</p>
              <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#242424]">
                {analytics.summary.latestCommunicationScore !== null
                  ? `${analytics.summary.latestCommunicationScore}%`
                  : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-[#E8E8E5] bg-[#FAFAF8] px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-[#737373]">Technical</p>
              <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#242424]">
                {analytics.summary.latestTechnicalScore !== null
                  ? `${analytics.summary.latestTechnicalScore}%`
                  : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-[#E8E8E5] bg-[#FAFAF8] px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-[#737373]">Recent Change</p>
              <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#242424] inline-flex items-center gap-1">
                {analytics.summary.scoreDelta === null ? (
                  '—'
                ) : analytics.summary.scoreDelta >= 0 ? (
                  <>
                    <TrendingUp className="h-4 w-4 text-[#355C4D]" aria-hidden="true" />
                    +{analytics.summary.scoreDelta} pts
                  </>
                ) : (
                  <>
                    <TrendingDown className="h-4 w-4 text-red-600" aria-hidden="true" />
                    {analytics.summary.scoreDelta} pts
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        {analyticsLoading && !analytics ? (
          <div className="h-64 flex items-center justify-center gap-2 text-xs text-[#737373]">
            <Loader2 className="h-4 w-4 animate-spin text-[#355C4D]" aria-hidden="true" />
            Loading performance trends...
          </div>
        ) : perfData.length === 0 ? (
          <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-[#E8E8E5] rounded-lg px-4">
            <p className="text-sm font-medium text-[#242424]">
              Complete your first mock interview to see your performance trends.
            </p>
            <p className="text-xs text-[#737373] mt-1 max-w-md">
              Your overall, communication, and technical scores will plot here automatically after
              each finished session.
            </p>
          </div>
        ) : (
          <div
            role="img"
            aria-label="Smooth line chart of interview performance scores over time"
            className="h-64 w-full min-w-0"
          >
            <ResponsiveContainer width="100%" height={256}>
              <LineChart data={perfData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(115, 115, 115, 0.16)"
                />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 12, fill: '#737373' }}
                  axisLine={{ stroke: 'rgba(115, 115, 115, 0.25)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 12, fill: '#737373' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#242424',
                    color: '#FAFAF8',
                    borderColor: '#355C4D',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(34, 34, 34, 0.12)',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="overallScore"
                  name="Overall Score"
                  stroke="#355C4D"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#355C4D' }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="averageScore"
                  name="Running Average"
                  stroke="#737373"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                />
                {hasCommunicationData && (
                  <Line
                    type="monotone"
                    dataKey="communicationScore"
                    name="Communication"
                    stroke="#6B9A86"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#6B9A86' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
                {hasTechnicalData && (
                  <Line
                    type="monotone"
                    dataKey="technicalScore"
                    name="Technical"
                    stroke="#A3B5AD"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#A3B5AD' }}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
