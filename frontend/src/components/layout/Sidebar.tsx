import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Briefcase, Users, FileText,
  Calendar, Bell, Settings, Brain, Building2,
  BarChart3, UserCircle, Upload, Search,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import type { Role } from '../../types';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles: Role[];
}

const navItems: NavItem[] = [
  { label: 'Dashboard',     to: '/dashboard',          icon: <LayoutDashboard size={18}/>, roles: ['PLATFORM_ADMIN','COMPANY_ADMIN','RECRUITER','INTERVIEWER','CANDIDATE'] },
  { label: 'Jobs',          to: '/jobs',               icon: <Briefcase size={18}/>,       roles: ['RECRUITER','COMPANY_ADMIN'] },
  { label: 'Browse Jobs',   to: '/jobs/search',        icon: <Search size={18}/>,          roles: ['CANDIDATE'] },
  { label: 'Applications',  to: '/applications',       icon: <FileText size={18}/>,        roles: ['RECRUITER','COMPANY_ADMIN','CANDIDATE'] },
  { label: 'Candidates',    to: '/candidates',         icon: <Users size={18}/>,           roles: ['RECRUITER','COMPANY_ADMIN'] },
  { label: 'Interviews',    to: '/interviews',         icon: <Calendar size={18}/>,        roles: ['RECRUITER','COMPANY_ADMIN','INTERVIEWER','CANDIDATE'] },
  { label: 'AI Assistant',  to: '/ai-assistant',       icon: <Brain size={18}/>,           roles: ['RECRUITER','COMPANY_ADMIN'] },
  { label: 'Notifications', to: '/notifications',      icon: <Bell size={18}/>,            roles: ['PLATFORM_ADMIN','COMPANY_ADMIN','RECRUITER','INTERVIEWER','CANDIDATE'] },
  { label: 'My Profile',    to: '/profile',            icon: <UserCircle size={18}/>,      roles: ['CANDIDATE'] },
  { label: 'My Resume',     to: '/resume',             icon: <Upload size={18}/>,          roles: ['CANDIDATE'] },
  { label: 'Company',       to: '/company',            icon: <Building2 size={18}/>,       roles: ['COMPANY_ADMIN'] },
  { label: 'Team',          to: '/company/users',      icon: <Users size={18}/>,           roles: ['COMPANY_ADMIN'] },
  { label: 'Platform',      to: '/platform',           icon: <BarChart3 size={18}/>,       roles: ['PLATFORM_ADMIN'] },
  { label: 'Settings',      to: '/settings',           icon: <Settings size={18}/>,        roles: ['PLATFORM_ADMIN','COMPANY_ADMIN','RECRUITER','INTERVIEWER','CANDIDATE'] },
];

export function Sidebar() {
  const { user } = useAuthStore();

  const visibleItems = navItems.filter(
    item => user?.role && item.roles.includes(user.role as Role)
  );

  return (
    <aside className="w-56 bg-white border-r border-gray-200 flex flex-col py-4">
      <div className="px-4 mb-4">
        <span className="text-lg font-bold text-blue-600">RecruitAI</span>
      </div>
      <nav className="flex-1 px-2 space-y-0.5 overflow-y-auto">
        {visibleItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`
            }
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
