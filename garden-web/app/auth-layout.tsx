'use client';

import { useAuth } from './auth-context';
import { usePathname } from 'next/navigation';

// Auth/setup screens never show the app nav chrome. Other public pages
// (e.g. the read-only /plants library) keep the nav for logged-in users;
// logged-out visitors never see the nav.
const CHROMELESS_PATHS = ['/login', '/register', '/setup'];

export function AuthNav({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  // Hide nav on auth screens and while loading / when logged out
  if (loading || !user || CHROMELESS_PATHS.includes(pathname)) {
    return null;
  }

  return <>{children}</>;
}
