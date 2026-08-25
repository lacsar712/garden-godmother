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
    // /api/settings requires a session — only fetch once logged in so an
    // anonymous visitor on a public page never triggers the 401 redirect
    // to /login. Default is already America/Phoenix in getGardenTimezone().
    if (!user) return;
    // On first load, fetch property timezone and cache it
    // Only fetch if not already cached
    if (typeof window !== 'undefined' && !localStorage.getItem('garden-timezone')) {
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
