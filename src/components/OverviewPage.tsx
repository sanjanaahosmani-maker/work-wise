import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { motion } from 'motion/react';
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
    accent: string;
    targetView: WorkspaceView;
  }> = [
    {
      label: 'Latest ATS Score',
      value: stats.lastAtsScore !== null ? `${stats.lastAtsScore}/100` : '—',
      caption: `${stats.atsChecksRun} ${stats.atsChecksRun === 1 ? 'check' : 'checks'} completed`,
      accent: 'text-teal-700',
      targetView: 'ats-checker',
    },
    {
      label: 'Questions Practiced',
      value: stats.questionsPracticed,
      caption: 'Evaluated across Q&A & mocks',
      accent: 'text-slate-900',
      targetView: 'mock-interview',
    },
    {
      label: 'Topics Mastered',
      value: stats.topicsStudied.length,
      caption: 'Tracked in Study Concepts',
      accent: 'text-emerald-700',
      targetView: 'study-concepts',
    },
    {
      label: 'Latest Mock Score',
      value: stats.lastMockScore !== null ? `${stats.lastMockScore}%` : '—',
      caption: `${stats.mockSessionsCompleted} ${stats.mockSessionsCompleted === 1 ? 'session' : 'sessions'} finished`,
      accent: 'text-amber-700',
      targetView: 'mock-interview',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Primary Readiness Hero */}
      <section className="relative overflow-hidden bg-[#0B192C] text-white border border-[#1A314F] rounded-2xl p-6 sm:p-8 lg:p-10 card-elevated">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #5eead4 1px, transparent 1px), linear-gradient(to bottom, #5eead4 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <div className="relative z-10 max-w-3xl">
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3 leading-[1.15]"
            style={{ textWrap: 'balance' }}
          >
            Prepare for your next technical interview in one focused workspace
          </h1>
          <p className="text-base text-slate-300 leading-relaxed mb-7 max-w-2xl">
            Build or AI-correct an ATS-ready resume, verify keyword alignment against real job
            descriptions, practice exam-mode Q&amp;A, and complete timed mock interviews.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => onNavigate('resume-builder')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0D9488] hover:bg-[#0F766E] rounded-xl transition-colors whitespace-nowrap shadow-sm"
            >
              Build Resume
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => onNavigate('mock-interview')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-100 bg-[#132642] border border-[#24426B] hover:bg-[#193255] rounded-xl transition-colors whitespace-nowrap"
            >
              Start Mock Interview
            </motion.button>
          </div>
        </div>
      </section>

      {/* 4-Column Readiness Metrics Row */}
      <section aria-label="Preparation summary">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {metricCards.map((card, i) => (
            <motion.button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.targetView)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="group text-left bg-white border border-slate-200 rounded-xl p-5 card-elevated card-interactive hover:border-teal-300 focus-visible:outline-2 focus-visible:outline-teal-600"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className={`mt-2 text-2xl font-bold font-mono tabular-nums ${card.accent}`}>
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.caption}</p>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Practice Activity Trends Chart */}
      <section
        aria-labelledby="practice-trends-heading"
        className="bg-white border border-slate-200 rounded-xl p-6 card-elevated"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="practice-trends-heading" className="text-base font-semibold text-slate-900">
              Practice Activity Trends
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Weekly questions practiced and mock sessions (includes sample baseline)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488] shrink-0" aria-hidden="true" />
              Questions Practiced
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#D97706] shrink-0" aria-hidden="true" />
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
                stroke="rgba(148, 163, 184, 0.25)"
              />
              <XAxis
                dataKey="period"
                tick={{ fontSize: 12, fill: '#94A3B8' }}
                axisLine={{ stroke: 'rgba(148, 163, 184, 0.35)' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: '#94A3B8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(13, 148, 136, 0.08)' }}
                contentStyle={{
                  backgroundColor: '#0B192C',
                  color: '#F8FAFC',
                  borderColor: '#1E3A5F',
                  borderRadius: '0.625rem',
                  fontSize: '12px',
                  boxShadow: '0 8px 20px rgba(11, 25, 44, 0.25)',
                }}
              />
              <Bar
                dataKey="questionsPracticed"
                name="Questions Practiced"
                fill="#0D9488"
                radius={[4, 4, 0, 0]}
                maxBarSize={34}
                isAnimationActive={false}
              />
              <Bar
                dataKey="mockSessionsCompleted"
                name="Mock Sessions Completed"
                fill="#D97706"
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
