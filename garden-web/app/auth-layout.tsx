'use client';

import { useAuth } from './auth-context';
import { usePathname } from 'next/navigation';

// Pages where the nav is always hidden, even for logged-in users.
// (/plants is public for anonymous browsing, but logged-in users keep the nav.)
const CHROMELESS_PATHS = ['/login', '/register', '/setup'];

export function AuthNav({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();

  // Hide nav on chromeless pages, for anonymous visitors, and while loading
  if (loading || !user || CHROMELESS_PATHS.includes(pathname)) {
    return null;
  }

  return <>{children}</>;
}
