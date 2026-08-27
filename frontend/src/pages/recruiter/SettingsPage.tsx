import { useAuthStore } from '../../store/authStore';
import { useNavigate } from 'react-router-dom';
import { User, Shield, LogOut } from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { Badge } from '../../components/common/Badge';

export function SettingsPage() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    logout();
    navigate('/login');
    toast.success('Logged out');
  };

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>

      {/* Profile */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <h2 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <User size={16} className="text-blue-500" /> Profile
        </h2>
        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Name</span>
            <span className="font-medium">{user?.firstName} {user?.lastName}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Email</span>
            <span className="font-medium">{user?.email}</span>
          </div>
          <div className="flex justify-between text-sm items-center">
            <span className="text-gray-500">Role</span>
            <Badge label={user?.role ?? ''} />
          </div>
          {user?.tenantId && (
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Tenant ID</span>
              <span className="text-xs text-gray-400 font-mono">{user.tenantId}</span>
            </div>
          )}
        </div>
      </div>

      {/* Security */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <h2 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
          <Shield size={16} className="text-green-500" /> Security
        </h2>
        <p className="text-sm text-gray-500">
          Your session is protected with JWT authentication.
          Tokens are stored securely in your browser's localStorage.
        </p>
      </div>

      {/* Logout */}
      <button onClick={handleLogout}
        className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-100 transition text-sm font-medium">
        <LogOut size={16} /> Sign Out
      </button>
    </div>
  );
}
