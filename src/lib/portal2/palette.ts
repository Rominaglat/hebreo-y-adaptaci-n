// Portal 2.0 — colour palette selection.
//
// The palette lives in code (src/styles/palettes.css). While a palette other
// than "original" is active, TenantContext skips the database branding so the
// inline CSS variables it would set don't override the palette.

export type PaletteId = 'original' | 'sol' | 'mar' | 'atardecer';

export const PALETTES: { id: PaletteId; name: string; swatch: string[] }[] = [
  { id: 'sol', name: 'Sol', swatch: ['#E9612E', '#159597', '#2F1C14', '#FFF8EE'] },
  { id: 'mar', name: 'Mediterráneo', swatch: ['#F0603D', '#127C88', '#10353D', '#FBF9F3'] },
  { id: 'atardecer', name: 'Atardecer', swatch: ['#E8622F', '#8A4CD1', '#33193A', '#FFF7F3'] },
  { id: 'original', name: 'Actual', swatch: ['#C4582A', '#9800E5', '#C4582A', '#FBF4DE'] },
];

/** The Portal 2.0 palette — chosen by Romina (2026-12-02). */
export const DEFAULT_PALETTE: PaletteId = 'atardecer';

/**
 * Demo-only floating picker so the team could compare palettes live.
 * Off now that Atardecer is chosen; while off, any palette saved in the
 * browser during the demo is ignored.
 */
export const PALETTE_PICKER_ENABLED = false;

const STORAGE_KEY = 'portal2:palette';

// Inline variables TenantContext sets from tenant_settings — cleared when a
// code palette takes over.
const TENANT_INLINE_VARS = [
  '--primary', '--ring', '--primary-foreground',
  '--sidebar-background', '--sidebar-primary', '--sidebar-foreground',
  '--sidebar-primary-foreground', '--sidebar-accent', '--sidebar-accent-foreground',
  '--sidebar-border', '--sidebar-ring',
  '--secondary', '--secondary-foreground', '--accent', '--accent-foreground',
  '--background', '--foreground', '--card', '--card-foreground', '--popover',
  '--popover-foreground', '--muted', '--muted-foreground', '--border', '--input',
];

export function getActivePalette(): PaletteId {
  if (!PALETTE_PICKER_ENABLED) return DEFAULT_PALETTE;
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as PaletteId | null;
    if (saved && PALETTES.some((p) => p.id === saved)) return saved;
  } catch { /* storage blocked */ }
  return DEFAULT_PALETTE;
}

export function applyPalette(id: PaletteId = getActivePalette()) {
  const root = document.documentElement;
  if (id === 'original') {
    root.removeAttribute('data-palette');
    return;
  }
  root.setAttribute('data-palette', id);
  TENANT_INLINE_VARS.forEach((v) => root.style.removeProperty(v));
}

export function setPalette(id: PaletteId) {
  const prev = getActivePalette();
  try { localStorage.setItem(STORAGE_KEY, id); } catch { /* ignore */ }
  // Going back to the database branding needs TenantContext to re-apply its
  // inline variables — a reload is the simplest correct way (demo-only path).
  if (id === 'original' && prev !== 'original') {
    window.location.reload();
    return;
  }
  applyPalette(id);
}
