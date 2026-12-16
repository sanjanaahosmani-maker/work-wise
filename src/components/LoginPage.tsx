import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { apiRequest } from '../lib/api';
import type { AuthUser } from '../types';

interface LoginPageProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSuccess: (user: AuthUser, token: string) => void;
}

const WORKFLOW_STAGES = [
  {
    stage: 'Resume Builder',
    detail: 'PDF, DOCX, or LinkedIn import with AI restructuring',
    metric: 'ATS-ready',
  },
  {
    stage: 'Interview Q&A',
    detail: 'Exam-mode practice with instant rubric scoring',
    metric: '12 roles',
  },
  {
    stage: 'Study Concepts',
    detail: 'Targeted deep dives linked directly from missed answers',
    metric: '3 tiers',
  },
  {
    stage: 'Mock Interview',
    detail: 'Timed voice & text sessions with final report',
    metric: 'Real-time',
  },
];

export function LoginPage({ theme, onToggleTheme, onSuccess }: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (!name.trim() || !email.trim() || !password) {
        setError('All fields are required.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, password, confirm_password: confirmPassword };

      const res = await apiRequest<{ success: boolean; user: AuthUser; token: string }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      onSuccess(res.user, res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAFAF8] text-[#222222]">
      {/* Left Editorial Rail */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between bg-[#355C4D] text-[#FAFAF8] p-10 xl:p-14 border-r border-[#2A4A3E]">
        {/* Brand Header */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FAFAF8]/15 border border-[#FAFAF8]/20 text-[#FAFAF8]">
            <Briefcase className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-base font-semibold tracking-tight text-[#FAFAF8]">IntervYou</span>
            <span className="block text-xs text-[#D8E2DD]">Interview Prep</span>
          </div>
        </div>

        {/* Core Thesis & Workflow Proof */}
        <div className="max-w-xl space-y-8 my-auto py-8">
          <div className="space-y-3">
            <h1
              className="text-2xl xl:text-3xl font-medium tracking-tight text-[#FAFAF8] leading-snug"
              style={{ textWrap: 'balance' }}
            >
              Step into every technical interview prepared.
            </h1>
            <p className="text-sm text-[#D8E2DD] leading-relaxed max-w-lg">
              One focused workspace to refine your resume, rehearse role-specific questions in exam
              mode, and close concept gaps before interview day.
            </p>
          </div>

          <div className="border border-[#FAFAF8]/20 rounded-[10px] bg-[#2A4A3E]/55 divide-y divide-[#FAFAF8]/15">
            {WORKFLOW_STAGES.map((item) => (
              <div
                key={item.stage}
                className="flex items-center justify-between gap-4 px-4 py-3.5"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <CheckCircle2
                    className="h-4 w-4 text-[#D8E2DD] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#FAFAF8]">{item.stage}</p>
                    <p className="text-xs text-[#C4D3CC] truncate">{item.detail}</p>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#D8E2DD] shrink-0">
                  {item.metric}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Quiet Footer */}
        <div className="flex items-center justify-between text-xs text-[#C4D3CC] pt-4 border-t border-[#FAFAF8]/15">
          <span>Role-specific evaluation &amp; ATS scoring</span>
          <span>Groq AI · Light &amp; Dark</span>
        </div>
      </aside>

      {/* Right Authentication Canvas */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-0 lg:p-12 bg-[#FAFAF8] bg-doodle-pattern relative">
        {/* Mobile Brand Showcase Banner */}
        <div className="lg:hidden bg-[#355C4D] text-[#FAFAF8] px-6 py-5 border-b border-[#2A4A3E] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FAFAF8]/15 border border-[#FAFAF8]/20 text-[#FAFAF8]">
                <Briefcase className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <span className="block text-sm font-semibold text-[#FAFAF8]">IntervYou</span>
                <span className="block text-[11px] text-[#D8E2DD]">Interview Prep</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center text-[#FAFAF8] bg-[#2A4A3E] border border-[#FAFAF8]/20 hover:bg-[#233E34] rounded-lg transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#FAFAF8]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[#FAFAF8]" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="text-sm font-medium text-[#D8E2DD] leading-snug">
            Step into every technical interview prepared.
          </p>
        </div>

        {/* Desktop Top Theme Toggle */}
        <div className="hidden lg:flex items-center justify-end">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-8 w-8 items-center justify-center text-[#222222] bg-white border border-[#E7E7E4] hover:bg-[#FAFAF8] rounded-lg transition-colors"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#82B29D]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-[#737373]" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Centered Form */}
        <div className="w-full max-w-sm mx-auto my-auto px-4 py-8 lg:px-0">
          <div className="bg-white border border-[#E7E7E4] rounded-[10px] p-6 sm:p-7 card-elevated space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-xl font-medium tracking-tight text-[#222222]">
              {mode === 'login' ? 'Sign in to your workspace' : 'Create your profile'}
            </h2>
            <p className="text-sm text-[#737373]">
              {mode === 'login'
                ? 'Enter your credentials to resume your interview prep.'
                : 'Set up your profile with an email and 8+ character password.'}
            </p>
          </div>

          {/* Segmented Mode Switcher */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200 rounded-xl relative"
          >
            {(['login', 'register'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchMode(tab)}
                  className={`relative z-10 py-2 px-3 text-xs font-semibold rounded-lg transition-colors ${
                    active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="authModePill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs border border-slate-200/80 -z-10"
                    />
                  )}
                  {tab === 'login' ? 'Log In' : 'Create Profile'}
                </button>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="login-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User
                    className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 transition-colors"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 transition-colors"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label
                  htmlFor="login-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock
                    className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="login-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg transition-colors shadow-xs hover:shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  {mode === 'login' ? 'Signing In...' : 'Creating Profile...'}
                </>
              ) : (
                <>
                  {mode === 'login' ? 'Log In to Workspace' : 'Create Profile & Continue'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </motion.button>
          </form>
          </div>
        </div>

        <p className="text-center text-xs text-[#737373] pb-6 lg:pb-0 px-6 lg:px-0">
          Your session progress and profile stay synced in your workspace.
        </p>
      </main>
    </div>
  );
}
