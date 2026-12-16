import { ArrowRight, ArrowUpRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WorkspaceStats, WorkspaceView } from '../types';
import { buildPracticeTrendSeries } from '../utils/practiceTrends';

interface OverviewPageProps {
  stats: WorkspaceStats;
  onNavigate: (view: WorkspaceView) => void;
}

export function OverviewPage({ stats, onNavigate }: OverviewPageProps) {
  const trendData = buildPracticeTrendSeries(
    stats.questionsPracticed,
    stats.mockSessionsCompleted
  );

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
      value: stats.questionsPracticed,
      caption: 'Evaluated across Q&A & mocks',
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
      value: stats.lastMockScore !== null ? `${stats.lastMockScore}%` : '—',
      caption: `${stats.mockSessionsCompleted} ${stats.mockSessionsCompleted === 1 ? 'session' : 'sessions'} finished`,
      targetView: 'mock-interview',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Primary Editorial Overview Banner */}
      <section className="bg-white border border-[#E7E7E4] rounded-[10px] p-6 sm:p-8 card-elevated">
        <div className="max-w-2xl">
          <h1
            className="text-xl sm:text-2xl font-medium tracking-tight text-[#222222] mb-2.5 leading-snug"
            style={{ textWrap: 'balance' }}
          >
            Prepare for your next technical interview in one focused workspace
          </h1>
          <p className="text-sm text-[#737373] leading-relaxed mb-6">
            Build or AI-correct an ATS-ready resume, verify keyword alignment against real job
            descriptions, practice exam-mode Q&amp;A, and complete timed mock interviews.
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
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#222222] bg-white border border-[#E7E7E4] hover:bg-[#FAFAF8] rounded-lg transition-colors whitespace-nowrap"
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
              className="group text-left bg-white border border-[#E7E7E4] rounded-lg p-5 card-elevated card-interactive hover:border-[#355C4D] focus-visible:outline-2 focus-visible:outline-[#355C4D]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#737373]">{card.label}</p>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-[#737373] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 text-2xl font-medium font-mono tabular-nums text-[#222222]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#737373]">{card.caption}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Practice Activity Trends Chart */}
      <section
        aria-labelledby="practice-trends-heading"
        className="bg-white border border-[#E7E7E4] rounded-[10px] p-6 card-elevated"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="practice-trends-heading" className="text-base font-medium text-[#222222]">
              Practice Activity Trends
            </h2>
            <p className="text-xs text-[#737373] mt-0.5">
              Weekly questions practiced and mock sessions (includes sample baseline)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#737373]">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#355C4D] shrink-0" aria-hidden="true" />
              Questions Practiced
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#9EB3AA] shrink-0" aria-hidden="true" />
              Mock Sessions Completed
            </span>
          </div>
        </div>

        <div
          role="img"
          aria-label="Bar chart of weekly questions practiced and mock sessions completed"
          className="h-64 w-full min-w-0"
        >
          <ResponsiveContainer width="100%" height={256}>
            <BarChart
              data={trendData}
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
                  backgroundColor: '#222222',
                  color: '#FAFAF8',
                  borderColor: '#355C4D',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgba(34, 34, 34, 0.12)',
                }}
              />
              <Bar
                dataKey="questionsPracticed"
                name="Questions Practiced"
                fill="#355C4D"
                radius={[4, 4, 0, 0]}
                maxBarSize={34}
                isAnimationActive={false}
              />
              <Bar
                dataKey="mockSessionsCompleted"
                name="Mock Sessions Completed"
                fill="#9EB3AA"
                radius={[4, 4, 0, 0]}
                maxBarSize={34}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
