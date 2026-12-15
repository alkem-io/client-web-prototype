/**
 * Seasonal logo switcher — prototype only.
 *
 * The top bar is production's `@/crd/layouts/Header`, which is read-only, so
 * this does not render a logo itself. It sets `data-logo-season` on <html>;
 * the matching CSS in src/styles/index.css hides CRD's mark and shows the
 * seasonal picture from public/logo-seasonal/ in its place.
 *
 * Option/Alt-click the logo to step to the next season (a plain click still
 * goes home). The choice is remembered across reloads; `?logo=<id>` in the
 * address sets it directly.
 *
 * NOT A PRODUCT FEATURE. Which seasonal logo is shown is decided by the
 * Alkemio team, not by users. The Option-click cycling exists only so the
 * prototype can show every variant; production should pick the season on
 * its side (e.g. by date or a platform setting) and offer users no control.
 *
 * Artwork: Figma "Alkemio Cards - Stickers - more", page "Selected Seasonal
 * Icons" (node 111:3178), exported with the grey page and white card removed.
 */
import { useEffect, useState } from 'react';

export const SEASONS = [
  { id: 'default', label: 'Standard' },
  { id: 'lunar-new-year', label: 'Lunar New Year' },
  { id: 'valentine', label: 'Valentine' },
  { id: 'easter', label: 'Easter' },
  { id: 'kings-day', label: "King's Day" },
  { id: 'pride', label: 'Pride' },
  { id: 'halloween', label: 'Halloween' },
  { id: 'sinterklaas', label: 'Sinterklaas' },
  { id: 'christmas', label: 'Christmas' },
] as const;

type SeasonId = (typeof SEASONS)[number]['id'];

const STORAGE_KEY = 'prototype.logoSeason';

// `?logo=halloween` in the address picks a season directly — handy for sharing a link.
function readStored(): SeasonId {
  if (typeof window === 'undefined') return 'default';
  const stored = new URLSearchParams(window.location.search).get('logo') ?? window.localStorage.getItem(STORAGE_KEY);
  return SEASONS.some(s => s.id === stored) ? (stored as SeasonId) : 'default';
}

export function SeasonalLogo() {
  const [season, setSeason] = useState<SeasonId>(readStored);
  const [flash, setFlash] = useState<string | null>(null);

  // Reflect the choice on <html>, where the CSS picks it up.
  useEffect(() => {
    const root = document.documentElement;
    if (season === 'default') delete root.dataset.logoSeason;
    else root.dataset.logoSeason = season;
    window.localStorage.setItem(STORAGE_KEY, season);
  }, [season]);

  // Option/Alt-click on the logo cycles. Capture phase on window runs before
  // React's own handlers, so the home link never navigates on that click.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!e.altKey) return;
      const target = e.target as Element | null;
      if (!target?.closest('header a:has([data-name="alkemio-logo"])')) return;
      e.preventDefault();
      e.stopPropagation();
      setSeason(current => {
        const next = SEASONS[(SEASONS.findIndex(s => s.id === current) + 1) % SEASONS.length];
        setFlash(next.label);
        return next.id;
      });
    };
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, []);

  // The season name shows briefly after each step.
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 1400);
    return () => window.clearTimeout(t);
  }, [flash]);

  if (!flash) return null;
  return (
    <div
      role="status"
      className="fixed left-4 top-16 z-[100] rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background shadow-md pointer-events-none"
    >
      {flash}
    </div>
  );
}
