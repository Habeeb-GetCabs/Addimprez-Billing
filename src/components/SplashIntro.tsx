import { Component, ErrorInfo, ReactNode, useEffect, useRef, useState } from 'react';
import {
  ADDIMPREZ_BRAND_NAME,
  ADDIMPREZ_LOGO_BASE64,
  ADDIMPREZ_LOGO_PATH,
} from '../assets/brandingData';

declare global {
  interface Window {
    AddimprezSystemBars?: {
      setSplashImmersive?: (immersive: boolean) => void;
    };
  }
}

/**
 * Tracks whether the fresh-launch splash intro has already played during
 * this JS runtime. In Capacitor Android WebView, returning from the
 * background preserves the runtime, so the splash will not replay.
 */
let hasSplashPlayed = false;

export function shouldShowSplashIntro(): boolean {
  return !hasSplashPlayed;
}

function setNativeSplashImmersive(immersive: boolean): void {
  try {
    window.AddimprezSystemBars?.setSplashImmersive?.(immersive);
  } catch {
    // Ignore when running outside the native Android shell.
  }
}

function setMetaThemeColor(color: string): void {
  try {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', color);
    }
  } catch {
    // Ignore DOM access issues.
  }
}

interface SplashErrorBoundaryProps {
  onFail: () => void;
  children: ReactNode;
}

interface SplashErrorBoundaryState {
  hasError: boolean;
}

class SplashErrorBoundary extends Component<SplashErrorBoundaryProps, SplashErrorBoundaryState> {
  public state: SplashErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): SplashErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(_error: Error, _info: ErrorInfo): void {
    this.props.onFail();
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

interface SplashIntroProps {
  onComplete: () => void;
}

const SPLASH_HOLD_MS = 2200;
const SPLASH_EXIT_MS = 550;
const SPLASH_REDUCED_HOLD_MS = 1800;
const SPLASH_REDUCED_EXIT_MS = 350;
const SPLASH_HARD_FAILSAFE_MS = 3600;
const SPLASH_THEME_COLOR = '#fcfdff';

function SplashIntroContent({ onComplete }: SplashIntroProps) {
  const [phase, setPhase] = useState<'active' | 'exiting'>('active');
  const [logoSrc, setLogoSrc] = useState<string>(ADDIMPREZ_LOGO_PATH);
  const [logoFailed, setLogoFailed] = useState(false);
  const finishedRef = useRef(false);
  const originalThemeColorRef = useRef<string>('#090e17');

  const finishSplash = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    hasSplashPlayed = true;
    setNativeSplashImmersive(false);
    setMetaThemeColor(originalThemeColorRef.current);
    onComplete();
  };

  useEffect(() => {
    if (hasSplashPlayed) {
      finishSplash();
      return;
    }

    // Preserve the app's original theme-color so we can restore it seamlessly.
    try {
      const meta = document.querySelector('meta[name="theme-color"]');
      const current = meta?.getAttribute('content');
      if (current) originalThemeColorRef.current = current;
    } catch {
      // Fallback already set to #090e17.
    }

    setMetaThemeColor(SPLASH_THEME_COLOR);
    setNativeSplashImmersive(true);

    let prefersReducedMotion = false;
    try {
      prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    } catch {
      prefersReducedMotion = false;
    }

    const holdMs = prefersReducedMotion ? SPLASH_REDUCED_HOLD_MS : SPLASH_HOLD_MS;
    const exitMs = prefersReducedMotion ? SPLASH_REDUCED_EXIT_MS : SPLASH_EXIT_MS;

    const exitTimer = window.setTimeout(() => {
      setPhase('exiting');
      setNativeSplashImmersive(false);
      setMetaThemeColor(originalThemeColorRef.current);
    }, holdMs);

    const completeTimer = window.setTimeout(() => {
      finishSplash();
    }, holdMs + exitMs);

    // Hard safety net so the app always opens even if timers/animations stall.
    const failsafeTimer = window.setTimeout(() => {
      finishSplash();
    }, SPLASH_HARD_FAILSAFE_MS);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(completeTimer);
      window.clearTimeout(failsafeTimer);
      setNativeSplashImmersive(false);
      setMetaThemeColor(originalThemeColorRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogoError = () => {
    if (logoSrc !== ADDIMPREZ_LOGO_BASE64) {
      setLogoSrc(ADDIMPREZ_LOGO_BASE64);
    } else {
      setLogoFailed(true);
    }
  };

  const isExiting = phase === 'exiting';

  return (
    <div
      aria-label={`${ADDIMPREZ_BRAND_NAME} loading`}
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none bg-[#fcfdff]"
      style={{
        width: '100vw',
        height: '100dvh',
        minHeight: '100vh',
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
        pointerEvents: isExiting ? 'none' : 'auto',
        opacity: isExiting ? 0 : 1,
        transform: isExiting ? 'scale(1.03)' : 'scale(1)',
        transition:
          'opacity 550ms cubic-bezier(0.4, 0, 0.2, 1), transform 550ms cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    >
      {/* Subtle studio ambient lighting derived from the official Addimprez brand triad */}
      <div
        aria-hidden="true"
        className="splash-ambient-blue pointer-events-none absolute -top-[18%] -left-[16%] h-[68vmax] w-[68vmax] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(42, 104, 177, 0.14) 0%, rgba(42, 104, 177, 0.05) 38%, rgba(252, 253, 255, 0) 70%)',
        }}
      />
      <div
        aria-hidden="true"
        className="splash-ambient-red pointer-events-none absolute -bottom-[18%] -left-[18%] h-[64vmax] w-[64vmax] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(226, 30, 68, 0.10) 0%, rgba(226, 30, 68, 0.035) 40%, rgba(252, 253, 255, 0) 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="splash-ambient-gold pointer-events-none absolute -bottom-[16%] -right-[16%] h-[66vmax] w-[66vmax] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(251, 202, 1, 0.14) 0%, rgba(251, 202, 1, 0.045) 40%, rgba(252, 253, 255, 0) 72%)',
        }}
      />

      {/* Soft cinematic edge depth so the luminous center holds complete focus */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 82% 72% at 50% 50%, rgba(252, 253, 255, 0) 52%, rgba(15, 23, 42, 0.035) 100%)',
        }}
      />

      {/* Delicate single-pass diagonal studio light sheen */}
      <div
        aria-hidden="true"
        className="splash-studio-sheen pointer-events-none absolute inset-y-0 left-0 w-[44vw]"
        style={{
          background:
            'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.62) 50%, rgba(255,255,255,0) 100%)',
        }}
      />

      {/* Prominent unframed official Addimprez logo — zero card, box, or border */}
      <div className="relative z-10 flex w-full flex-col items-center justify-center px-6 sm:px-10">
        <div
          className="splash-logo-settle flex w-full items-center justify-center"
          style={{ maxWidth: 'min(86vw, 540px)' }}
        >
          {!logoFailed ? (
            <img
              src={logoSrc}
              alt={ADDIMPREZ_BRAND_NAME}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={handleLogoError}
              className="splash-logo-curtain h-auto w-full object-contain mix-blend-multiply"
              style={{
                aspectRatio: '919 / 258',
              }}
            />
          ) : (
            <span className="splash-logo-curtain text-center text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl">
              {ADDIMPREZ_BRAND_NAME}
            </span>
          )}
        </div>

        {/* Hairline tricolor accent rule echoing the official Addimprez letterhead */}
        <div
          aria-hidden="true"
          className="splash-brand-bar mt-7 flex h-[2.5px] overflow-hidden rounded-full sm:mt-8"
          style={{ width: 'min(56vw, 320px)' }}
        >
          <span className="h-full flex-1 bg-[#2a68b1]" />
          <span className="h-full flex-1 bg-[#e21e44]" />
          <span className="h-full flex-1 bg-[#fbca01]" />
        </div>
      </div>
    </div>
  );
}

export function SplashIntro({ onComplete }: SplashIntroProps) {
  return (
    <SplashErrorBoundary onFail={onComplete}>
      <SplashIntroContent onComplete={onComplete} />
    </SplashErrorBoundary>
  );
}
