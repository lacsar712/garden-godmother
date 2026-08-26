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
    // Skip for anonymous visitors (public pages) — the settings endpoint
    // requires auth, and a 401 there would force a redirect to /login.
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
