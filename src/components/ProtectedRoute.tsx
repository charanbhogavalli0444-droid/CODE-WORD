import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface ProtectedRouteProps {
  children: ReactNode;
  mode: 'patient' | 'doctor_approved' | 'doctor_any' | 'admin';
}

export function ProtectedRoute({ children, mode }: ProtectedRouteProps) {
  const { user, authReady, isApprovedDoctor, isAdmin } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-6">
        <span className="font-label text-label-lg text-light-on-surface-variant">
          Loading secure session...
        </span>
      </div>
    );
  }

  if (!user) {
    const target = mode === 'patient' ? '/patient/login' : '/doctor/login';
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`${target}?next=${next}`} replace />;
  }

  if (mode === 'doctor_approved' && !isApprovedDoctor) {
    return <Navigate to="/doctor/profile" replace />;
  }

  if (mode === 'admin' && !isAdmin) {
    return <Navigate to="/doctor/profile" replace />;
  }

  return <>{children}</>;
}
