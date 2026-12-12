import { useEffect, useRef } from 'react';
import { COURT_MARKUP } from './legacy/courtMarkup';
import { mountLegacyCourt } from './legacy/mountLegacyCourt';

/**
 * Phase 1 React 19 application shell.
 * Hosts the existing full Commander's Court UI wired to @commanders-court/engine and /api,
 * allowing incremental component-by-component React migration in follow-up PRs.
 */
export function App() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = COURT_MARKUP;
    const cleanup = mountLegacyCourt();
    return () => {
      cleanup();
      host.innerHTML = '';
    };
  }, []);

  return <div ref={hostRef} className="min-h-screen flex flex-col" />;
}
