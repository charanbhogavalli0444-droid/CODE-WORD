import { type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

interface DoctorShellProps {
  children: ReactNode;
}

export function DoctorShell({ children }: DoctorShellProps) {
  const { doctorProfile, isAdmin, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/doctor/login');
  };

  const navItems = [
    { label: 'Retrieve', to: '/doctor/retrieve' },
    { label: 'Dashboard', to: '/doctor/dashboard' },
    { label: 'History', to: '/doctor/history' },
    { label: 'Profile', to: '/doctor/profile' },
    ...(isAdmin ? [{ label: 'Admin', to: '/admin/doctors' }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      <header className="border-b border-light-outline-variant bg-light-surface">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/doctor/retrieve"
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-tangerine inline-block" aria-hidden="true" />
              <span className="font-display text-title-md text-cobalt">CODEWORD</span>
            </Link>
            <span className="hidden sm:inline-block font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
              · Doctor Portal
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-5" aria-label="Doctor portal navigation">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-cobalt underline underline-offset-8 decoration-2 decoration-tangerine'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-gutter-md shrink-0">
            {doctorProfile && (
              <div className="hidden lg:flex flex-col items-end">
                <span className="font-label text-label-lg text-light-on-surface whitespace-nowrap">
                  {doctorProfile.displayName}
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                  {doctorProfile.clinicName} · {doctorProfile.staffId}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="px-3.5 py-2 rounded border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap shrink-0"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="md:hidden border-b border-light-outline-variant bg-light-surface-container-low px-4 py-2 flex items-center gap-4 overflow-x-auto">
        {navItems.map((item) => {
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`font-label text-label-sm whitespace-nowrap shrink-0 py-1 ${
                active ? 'text-cobalt underline underline-offset-4 decoration-2 decoration-tangerine' : 'text-light-on-surface-variant'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {children}
    </div>
  );
}
