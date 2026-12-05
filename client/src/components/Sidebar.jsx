import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  ListChecks,
  Film,
  FolderOpen,
  Camera,
  Send,
  History,
  Settings,
} from 'lucide-react';

const navItems = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'AI Studio', path: '/studio', icon: Sparkles },
  { name: 'Job Queue', path: '/queue', icon: ListChecks },
  { name: 'Video Editor', path: '/editor', icon: Film },
  { name: 'Projects', path: '/projects', icon: FolderOpen },
  { name: 'Instagram', path: '/instagram', icon: Camera },
  { name: 'Publishing', path: '/publishing', icon: Send },
  { name: 'History', path: '/history', icon: History },
  { name: 'Settings', path: '/settings', icon: Settings },
];

const Sidebar = () => {
  return (
    <aside className="w-64 shrink-0 bg-surface border-r border-outline p-4 flex flex-col justify-between gap-6">
      <nav aria-label="Primary navigation" className="flex flex-col gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
                }`
              }
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span>{item.name}</span>
            </NavLink>
          );
        })}
      </nav>

      <article className="rounded-xl bg-surface-container-low border border-outline p-3.5 flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-success shrink-0" />
          <span className="text-xs font-semibold text-on-surface">
            Telugu &amp; English AI — Ready
          </span>
        </div>
        <p className="text-xs text-on-surface-variant leading-relaxed">
          Free-tier failover protection active. Zero paid API charges guaranteed.
        </p>
      </article>
    </aside>
  );
};

export default Sidebar;
