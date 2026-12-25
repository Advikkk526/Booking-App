import React, { useState } from 'react';
import { Download, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC<{ variant?: 'inline' | 'panel' }> = ({ variant = 'inline' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (!isInstallable && !isIOS) {
    if (variant === 'panel') {
      return (
        <p className="text-xs text-[var(--cova-text-muted)]">
          To install Cova on mobile or desktop, open this page in Chrome/Edge and choose &ldquo;Install app&rdquo; or Safari &ldquo;Add to Home Screen&rdquo;.
        </p>
      );
    }
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
        className="h-10 px-4 rounded-xl border border-[var(--cova-border)] bg-[var(--cova-surface)] hover:bg-[var(--cova-surface-muted)] text-xs font-medium text-[var(--cova-text)] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        {isInstallable ? 'Install app' : 'Install on iOS'}
      </button>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl bg-[var(--cova-surface)] p-6 border border-[var(--cova-border)] shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[var(--cova-text)]">
              Install Cova on iPhone / iPad
            </h3>
            <p className="mt-2 text-sm text-[var(--cova-text-secondary)] leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and select <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full h-11 rounded-xl bg-[var(--cova-accent)] text-white text-sm font-medium cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 rounded-xl bg-[var(--cova-text)] text-white px-4 py-2.5 text-xs font-medium shadow-lg inline-flex items-center gap-2">
      <WifiOff className="w-3.5 h-3.5" />
      Offline — viewing cached app shell
    </div>
  );
};
