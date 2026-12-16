import { useEffect, useRef, useState } from 'react';
import { Menu, MessageSquareText, Moon, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AtsCheckerPage } from './components/AtsCheckerPage';
import { FakeJobDetectionPage } from './components/FakeJobDetectionPage';
import { InterviewQaPage } from './components/InterviewQaPage';
import { LoginPage } from './components/LoginPage';
import { MockInterviewPage } from './components/MockInterviewPage';
import { OverviewPage } from './components/OverviewPage';
import { ProfilePage } from './components/ProfilePage';
import { ResumeBuilderPage } from './components/ResumeBuilderPage';
import { Sidebar } from './components/Sidebar';
import { StudyConceptsPage } from './components/StudyConceptsPage';
import { apiRequest } from './lib/api';
import type {
  AuthUser,
  StudyConceptRedirectPayload,
  UserProfileDetails,
  WorkspaceStats,
  WorkspaceView,
} from './types';

const STATS_STORAGE_PREFIX = 'workwise_user_stats_v2_';
const THEME_STORAGE_KEY = 'workwise_theme_v1';

function loadSavedTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const DEFAULT_STATS: WorkspaceStats = {
  resumesBuilt: 0,
  atsChecksRun: 0,
  questionsPracticed: 0,
  qaQuestionsPracticed: 0,
  topicsStudied: [],
  mockSessionsCompleted: 0,
  lastAtsScore: null,
  lastMockScore: null,
};

const VIEW_TITLES: Record<WorkspaceView, string> = {
  overview: 'Overview',
  'resume-builder': 'Resume Builder',
  'ats-checker': 'ATS Checker',
  'interview-qa': 'Interview Q&A',
  'study-concepts': 'Study Concepts',
  'mock-interview': 'Mock Interview',
  'fake-job-detection': 'Fake Job Detection',
  profile: 'Profile',
};

const PROFILE_STORAGE_PREFIX = 'workwise_user_profile_v1_';

function loadUserProfile(user: AuthUser): UserProfileDetails {
  const fallback: UserProfileDetails = {
    name: user.name,
    headline: '',
    targetRole: '',
    location: '',
    bio: '',
    photoDataUrl: '',
  };
  try {
    const raw = window.localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${user.email.toLowerCase()}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserProfileDetails>;
    return {
      ...fallback,
      ...parsed,
      name: parsed.name?.trim() || user.name,
    };
  } catch {
    return fallback;
  }
}

function loadUserStats(user: AuthUser): WorkspaceStats {
  try {
    const raw = window.localStorage.getItem(`${STATS_STORAGE_PREFIX}${user.email.toLowerCase()}`);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<WorkspaceStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      topicsStudied: Array.isArray(parsed.topicsStudied) ? parsed.topicsStudied : [],
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>(() => {
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as WorkspaceView | null;
    if (viewParam && viewParam in VIEW_TITLES) return viewParam;
    if (params.get('autostart') === '1') return 'resume-builder';
    return 'overview';
  });

  const [stats, setStats] = useState<WorkspaceStats>(DEFAULT_STATS);
  const [statsLoading, setStatsLoading] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadSavedTheme);
  const [sharedResumeText, setSharedResumeText] = useState('');
  const [pendingStudyConcept, setPendingStudyConcept] =
    useState<StudyConceptRedirectPayload | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth state kept strictly in React memory (never localStorage)
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDetails | null>(null);
  const cloudHydratedRef = useRef(false);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (activeView === 'overview') {
        url.searchParams.delete('view');
      } else {
        url.searchParams.set('view', activeView);
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history API errors
    }
  }, [activeView]);

  useEffect(() => {
    if (user) {
      try {
        window.localStorage.setItem(
          `${STATS_STORAGE_PREFIX}${user.email.toLowerCase()}`,
          JSON.stringify(stats)
        );
      } catch {
        // Ignore storage quota errors
      }
    }
    if (user && authToken && cloudHydratedRef.current) {
      void apiRequest('/user/stats', {
        method: 'PUT',
        body: JSON.stringify(stats),
      }, authToken).catch(() => {});
    }
  }, [stats, user, authToken]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleLogout = async () => {
    try {
      if (authToken) {
        await apiRequest('/auth/logout', { method: 'POST' }, authToken);
      }
    } catch {
      // Clear local session regardless
    } finally {
      cloudHydratedRef.current = false;
      setUser(null);
      setAuthToken(null);
      setUserProfile(null);
      setStats(DEFAULT_STATS);
    }
  };

  const handleResumeGenerated = (resumeText: string) => {
    setSharedResumeText(resumeText);
    setStats((prev) => ({
      ...prev,
      resumesBuilt: prev.resumesBuilt + 1,
    }));
  };

  const handleSendToAts = (resumeText: string) => {
    setSharedResumeText(resumeText);
    setActiveView('ats-checker');
  };

  const handleAtsComplete = (score: number) => {
    setStats((prev) => ({
      ...prev,
      atsChecksRun: prev.atsChecksRun + 1,
      lastAtsScore: score,
    }));
  };

  const handleQuestionPracticed = () => {
    setStats((prev) => ({
      ...prev,
      qaQuestionsPracticed: (prev.qaQuestionsPracticed ?? 0) + 1,
      questionsPracticed: prev.questionsPracticed + 1,
    }));
  };

  const handleToggleTopicStudied = (topicKey: string) => {
    setStats((prev) => {
      const exists = prev.topicsStudied.includes(topicKey);
      return {
        ...prev,
        topicsStudied: exists
          ? prev.topicsStudied.filter((t) => t !== topicKey)
          : [...prev.topicsStudied, topicKey],
      };
    });
  };

  const handleMockCompleted = (averageScore: number, questionsAnswered: number) => {
    setStats((prev) => ({
      ...prev,
      mockSessionsCompleted: prev.mockSessionsCompleted + 1,
      questionsPracticed: prev.questionsPracticed + questionsAnswered,
      lastMockScore: averageScore,
    }));
    if (authToken) {
      void apiRequest<{
        success: boolean;
        profile: UserProfileDetails | null;
        stats: WorkspaceStats;
      }>('/user/data', {}, authToken)
        .then((res) => {
          if (res.stats) setStats(res.stats);
        })
        .catch(() => {});
    }
  };

  if (!user) {
    return (
      <LoginPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onSuccess={(authedUser, token) => {
          cloudHydratedRef.current = false;
          setStatsLoading(true);
          setUser(authedUser);
          setAuthToken(token);
          const localProfile = loadUserProfile(authedUser);
          setUserProfile(localProfile);
          setStats(loadUserStats(authedUser));

          void apiRequest<{
            success: boolean;
            profile: UserProfileDetails | null;
            stats: WorkspaceStats;
          }>('/user/data', {}, token)
            .then((res) => {
              if (res.profile) {
                setUserProfile(res.profile);
                try {
                  window.localStorage.setItem(
                    `${PROFILE_STORAGE_PREFIX}${authedUser.email.toLowerCase()}`,
                    JSON.stringify(res.profile)
                  );
                } catch {
                  // Ignore storage quota errors
                }
              } else {
                void apiRequest('/user/profile', {
                  method: 'PUT',
                  body: JSON.stringify(localProfile),
                }, token).catch(() => {});
              }

              if (res.stats) {
                setStats(res.stats);
              }
              cloudHydratedRef.current = true;
            })
            .catch(() => {
              cloudHydratedRef.current = true;
            })
            .finally(() => {
              setStatsLoading(false);
            });
        }}
      />
    );
  }

  const activeProfile: UserProfileDetails = userProfile ?? {
    name: user.name,
    headline: '',
    targetRole: '',
    location: '',
    bio: '',
    photoDataUrl: '',
  };

  const handleSaveProfile = (next: UserProfileDetails) => {
    setUserProfile(next);
    try {
      window.localStorage.setItem(
        `${PROFILE_STORAGE_PREFIX}${user.email.toLowerCase()}`,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota errors
    }
    if (authToken) {
      void apiRequest('/user/profile', {
        method: 'PUT',
        body: JSON.stringify(next),
      }, authToken).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen flex bg-[#FAFAF8] text-[#222222]">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        profilePhotoUrl={activeProfile.photoDataUrl}
        displayName={activeProfile.name}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="h-16 bg-white border-b border-[#E7E7E4] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#737373] hover:bg-[#FAFAF8] hover:text-[#222222]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => setActiveView('overview')}
                className="hidden sm:inline text-[#737373] hover:text-[#355C4D] transition-colors whitespace-nowrap font-medium"
              >
                Workspace
              </button>
              <span className="hidden sm:inline text-[#E7E7E4]" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#222222] truncate">
                {VIEW_TITLES[activeView]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center text-[#222222] bg-[#FAFAF8] hover:bg-slate-100 border border-[#E7E7E4] rounded-lg transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#82B29D]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[#737373]" aria-hidden="true" />
              )}
            </button>
            {activeView === 'overview' && (
              <button
                type="button"
                onClick={() => setActiveView('mock-interview')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#355C4D] hover:bg-[#2A4A3E] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                Interview Q&amp;A
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <div className="max-w-6xl mx-auto">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeView}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              >
                {activeView === 'overview' && (
                  <OverviewPage stats={stats} authToken={authToken} onNavigate={setActiveView} />
                )}
                {activeView === 'resume-builder' && (
                  <ResumeBuilderPage
                    onResumeGenerated={handleResumeGenerated}
                    onSendToAts={handleSendToAts}
                  />
                )}
                {activeView === 'ats-checker' && (
                  <AtsCheckerPage
                    initialResumeText={sharedResumeText}
                    onAnalysisComplete={handleAtsComplete}
                  />
                )}
                {activeView === 'interview-qa' && (
                  <InterviewQaPage
                    onQuestionPracticed={handleQuestionPracticed}
                    onKnowMore={(payload) => {
                      setPendingStudyConcept(payload);
                      setActiveView('study-concepts');
                    }}
                  />
                )}
                {activeView === 'study-concepts' && (
                  <StudyConceptsPage
                    studiedTopics={stats.topicsStudied}
                    onToggleTopicStudied={handleToggleTopicStudied}
                    initialConcept={pendingStudyConcept}
                    onClearInitialConcept={() => setPendingStudyConcept(null)}
                  />
                )}
                {activeView === 'mock-interview' && (
                  <MockInterviewPage authToken={authToken} onSessionCompleted={handleMockCompleted} />
                )}
                {activeView === 'fake-job-detection' && <FakeJobDetectionPage />}
                {activeView === 'profile' && (
                  <ProfilePage
                    user={user}
                    profile={activeProfile}
                    onSaveProfile={handleSaveProfile}
                    stats={stats}
                    loadingStats={statsLoading}
                    onNavigate={setActiveView}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
