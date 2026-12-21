import React from 'react';
import { AppStoreProvider, useAppStore } from './store/useAppStore';
import { AuthScreen } from './components/AuthScreen';
import { ResidentApp } from './pages/ResidentApp';
import { GuardApp } from './pages/GuardApp';
import { AdminDashboard } from './pages/AdminDashboard';
import { IncomingCallOverlay } from './components/IncomingCallOverlay';
import { cn } from './lib/utils';

const AppContent: React.FC = () => {
  const { state, authLoading, emailUnverified, unauthorizedEmail, toast } = useAppStore();

  const renderScreen = () => {
    if (authLoading || emailUnverified || unauthorizedEmail || !state.currentUser) return <AuthScreen />;
    if (state.currentUser.role === 'guard') return <GuardApp />;
    if (state.currentUser.role === 'admin') return <AdminDashboard />;
    return <ResidentApp />;
  };

  return (
    <>
      {renderScreen()}
      {/* Global non-stop incoming gate approval takeover for Residents */}
      <IncomingCallOverlay />
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-4 z-[100] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 animate-slide-up">
          <div
            className={cn(
              'rounded-2xl px-4 py-3 text-center text-xs font-bold text-white shadow-xl',
              toast.type === 'success'
                ? 'bg-emerald-700'
                : toast.type === 'alert'
                ? 'bg-rose-600'
                : 'bg-slate-900'
            )}
          >
            {toast.message}
          </div>
        </div>
      )}
    </>
  );
};

export default function App() {
  return (
    <AppStoreProvider>
      <AppContent />
    </AppStoreProvider>
  );
}
