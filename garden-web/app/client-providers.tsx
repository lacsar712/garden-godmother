'use client';

import { useEffect } from 'react';
import { ToastProvider } from './toast';
import { ModalProvider } from './confirm-modal';
import { setGardenTimezone } from './timezone';
import { getSettings } from './api';
import { AuthProvider, useAuth } from './auth-context';

function TimezoneInitializer() {
  const { user } = useAuth();
  useEffect(() => {
    // /api/settings requires a session, and apiFetch redirects to /login on a
    // 401. Only fetch once we actually have a user so anonymous visitors on
    // public pages (e.g. the read-only plant library) aren't bounced to login.
    // On first load, fetch property timezone and cache it (only if not cached).
    if (user && typeof window !== 'undefined' && !localStorage.getItem('garden-timezone')) {
      getSettings()
        .then((data: { property?: { timezone?: string } }) => {
          setGardenTimezone(data?.property?.timezone || 'America/Phoenix');
        })
        .catch(() => {
          // Default is already America/Phoenix in getGardenTimezone()
        });
    }
  }, [user]);
  return null;
}

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <ToastProvider>
        <ModalProvider>
          <TimezoneInitializer />
          {children}
        </ModalProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
