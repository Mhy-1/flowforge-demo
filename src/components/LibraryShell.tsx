'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { getStorageWarning, subscribeToLibrary } from '@/lib/mock-db';
import { Footer } from './Footer';
import './library.css';

export default function LibraryShell({ children }: { children: React.ReactNode }) {
  const message = useSyncExternalStore(subscribeToLibrary, getStorageWarning, () => null);
  useEffect(() => {
    const root = document.documentElement;
    root.lang = 'ar';
    root.dir = 'rtl';
    return () => {
      root.lang = 'en';
      root.dir = 'ltr';
    };
  }, []);
  return (
    <div lang="ar" dir="rtl" className="libraryShell font-sans">
      {message && (
        <p role="status" className="storageWarning">
          {message}
        </p>
      )}
      {children}
      <Footer />
    </div>
  );
}
