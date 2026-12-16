import { useEffect } from 'react';
import {
  BookOpen,
  Briefcase,
  CheckSquare,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  Video,
  X,
} from 'lucide-react';
import type { AuthUser, WorkspaceView } from '../types';

interface SidebarProps {
  activeView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  user: AuthUser;
  profilePhotoUrl?: string;
  displayName?: string;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: WorkspaceView;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'resume-builder', label: 'Resume Builder', icon: FileText },
  { id: 'ats-checker', label: 'ATS Checker', icon: CheckSquare },
  { id: 'study-concepts', label: 'Study Concepts', icon: BookOpen },
  { id: 'mock-interview', label: 'Mock Interview', icon: Video },
  { id: 'fake-job-detection', label: 'Fake Job Detection', icon: ShieldAlert },
];

export function Sidebar({
  activeView,
  onNavigate,
  user,
  profilePhotoUrl,
  displayName,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (view: WorkspaceView) => {
    onNavigate(view);
    onCloseMobile();
  };

  const resolvedName = displayName || user.name;
  const initials =
    resolvedName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'U';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white text-[#222222] border-r border-[#E7E7E4]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-[#E7E7E4] shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="group flex items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#355C4D] rounded-lg py-1"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#355C4D] text-white">
            <Briefcase className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-[#222222]">
              IntervYou
            </span>
            <span className="block text-[11px] font-normal text-[#737373]">
              Interview Prep
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-[#737373] hover:bg-[#FAFAF8] hover:text-[#222222]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav aria-label="Workspace navigation" className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        <p className="px-3 pb-2 text-xs font-medium text-[#737373]">
          Modules
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group relative w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#355C4D] ${
                isActive
                  ? 'bg-teal-50 text-[#355C4D] font-medium border border-[#D8E2DD]'
                  : 'text-[#737373] font-normal hover:bg-[#FAFAF8] hover:text-[#222222]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#355C4D]' : 'text-[#737373] group-hover:text-[#222222]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </span>
              {isActive && (
                <ChevronRight
                  className="h-3.5 w-3.5 text-[#355C4D] shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Profile Button Footer */}
      <div className="p-3 border-t border-[#E7E7E4] shrink-0">
        <div
          className={`flex items-center justify-between gap-2 rounded-lg p-2 border transition-colors ${
            activeView === 'profile'
              ? 'bg-teal-50 border-[#D8E2DD]'
              : 'bg-[#FAFAF8] border-[#E7E7E4] hover:border-[#D4D4CE]'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('profile')}
            aria-current={activeView === 'profile' ? 'page' : undefined}
            className="group flex items-center gap-2.5 min-w-0 flex-1 text-left"
          >
            {profilePhotoUrl ? (
              <img
                src={profilePhotoUrl}
                alt={resolvedName}
                className="h-8 w-8 rounded-full object-cover border border-[#E7E7E4] shrink-0"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#355C4D] text-white text-xs font-medium shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#222222] truncate">{resolvedName}</p>
              <p className="text-[11px] text-[#737373] truncate">
                Profile &amp; Progress
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            title="Log out"
            className="p-1.5 rounded-md text-[#737373] hover:text-[#222222] hover:bg-slate-200 transition-colors shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
