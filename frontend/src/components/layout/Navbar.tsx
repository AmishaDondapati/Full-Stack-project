import { Bell, LogOut, User } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import toast from 'react-hot-toast';

export function Navbar() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Continue logout even if API call fails
    } finally {
      logout();
      navigate('/login');
      toast.success('Logged out successfully');
    }
  };

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="text-xl font-bold text-primary-600">RecruitAI</span>
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate('/notifications')}
          className="p-2 rounded-full text-gray-500 hover:bg-gray-100 transition"
          aria-label="Notifications"
        >
          <Bell size={20} />
        </button>

        <div className="flex items-center gap-2 text-sm text-gray-700">
          <User size={16} className="text-primary-500" />
          <span>{user?.firstName} {user?.lastName}</span>
          <span className="px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-medium">
            {user?.role?.replace('_', ' ')}
          </span>
        </div>

        <button
          onClick={handleLogout}
          className="p-2 rounded-full text-gray-500 hover:bg-red-50 hover:text-red-600 transition"
          aria-label="Logout"
        >
          <LogOut size={20} />
        </button>
      </div>
    </header>
  );
}
