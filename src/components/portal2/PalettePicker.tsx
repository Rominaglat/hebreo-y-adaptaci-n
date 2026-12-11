import { useState } from 'react';
import { Palette, X } from 'lucide-react';
import { PALETTES, PALETTE_PICKER_ENABLED, getActivePalette, setPalette, type PaletteId } from '@/lib/portal2/palette';
import { cn } from '@/lib/utils';

/**
 * Demo-only floating control to compare the Portal 2.0 palettes live.
 * Disabled (PALETTE_PICKER_ENABLED=false) once a palette is chosen.
 */
export function PalettePicker() {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<PaletteId>(getActivePalette());
  if (!PALETTE_PICKER_ENABLED) return null;

  const choose = (id: PaletteId) => {
    setActive(id);
    setPalette(id);
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2" dir="ltr">
      {open && (
        <div className="rounded-2xl border border-border bg-card shadow-xl p-3 w-60">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Paleta de colores</p>
            <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-muted" aria-label="Cerrar">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-1.5">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                onClick={() => choose(p.id)}
                className={cn(
                  'w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-medium transition-colors text-start',
                  active === p.id ? 'bg-primary/10 ring-1 ring-primary' : 'hover:bg-muted',
                )}
              >
                <span className="flex -space-x-1.5">
                  {p.swatch.map((c) => (
                    <span key={c} className="w-5 h-5 rounded-full border-2 border-card" style={{ background: c }} />
                  ))}
                </span>
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className="h-11 px-4 rounded-full bg-foreground text-background shadow-lg flex items-center gap-2 text-sm font-semibold hover:opacity-90"
      >
        <Palette className="w-4 h-4" />
        Colores
      </button>
    </div>
  );
}
