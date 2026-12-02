import { motion } from 'framer-motion';
import { Check, Star } from 'lucide-react';
import type { Journey } from '@/lib/portal2/journey';
import { useP2 } from '@/lib/portal2/i18n';
import { cn } from '@/lib/utils';

interface Props {
  journey: Journey;
  selected: number;
  onSelect: (index: number) => void;
  avatarUrl?: string | null;
  initials?: string;
}

// Board geometry (SVG viewBox units). Stops zig-zag down a winding road.
const W = 360;
const ROW = 175;
const TOP = 95;
const xs = [92, 268];
const pos = (i: number) => ({ x: xs[i % 2], y: TOP + i * ROW });

function roadPath(points: { x: number; y: number }[]) {
  let d = `M ${W / 2} 0 C ${W / 2} 40 ${points[0].x} ${points[0].y - 70} ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    d += ` C ${a.x} ${a.y + 95} ${b.x} ${b.y - 95} ${b.x} ${b.y}`;
  }
  return d;
}

// Decorations — trees, flowers, rocks — placed away from the road.
const DECOR: { x: number; y: number; e: string; s: number }[] = [
  { x: 300, y: 40, e: '🌳', s: 26 }, { x: 40, y: 60, e: '🌼', s: 16 },
  { x: 205, y: 165, e: '🌳', s: 30 }, { x: 330, y: 205, e: '🌸', s: 16 },
  { x: 30, y: 250, e: '🌲', s: 26 }, { x: 160, y: 300, e: '🪨', s: 18 },
  { x: 330, y: 380, e: '🌳', s: 28 }, { x: 45, y: 420, e: '🌻', s: 18 },
  { x: 190, y: 470, e: '🌲', s: 24 }, { x: 25, y: 560, e: '🌳', s: 30 },
  { x: 335, y: 590, e: '🌼', s: 16 }, { x: 170, y: 640, e: '🌸', s: 16 },
  { x: 320, y: 720, e: '🌲', s: 26 }, { x: 40, y: 770, e: '🪨', s: 18 },
];

export function JourneyMap({ journey, selected, onSelect, avatarUrl, initials }: Props) {
  const { tr, l } = useP2();
  const n = journey.stages.length;
  const points = journey.stages.map((_, i) => pos(i));
  const goal = { x: W / 2, y: TOP + n * ROW - 40 };
  const H = goal.y + 70;
  const fullRoad = roadPath([...points, goal]);
  // Travelled road: up to the current stop (or the goal when all done).
  const travelledPoints = journey.currentIndex >= n ? [...points, goal] : points.slice(0, journey.currentIndex + 1);
  const travelled = roadPath(travelledPoints);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-border/60 shadow-lg" style={{ aspectRatio: `${W} / ${H}` }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id="land" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" className="[stop-color:hsl(var(--map-land-1))]" />
            <stop offset="100%" className="[stop-color:hsl(var(--map-land-2))]" />
          </linearGradient>
        </defs>
        <rect width={W} height={H} fill="url(#land)" />
        {/* river */}
        <path
          d={`M -10 ${H * 0.32} C 80 ${H * 0.28} 120 ${H * 0.4} 200 ${H * 0.37} S 330 ${H * 0.3} 380 ${H * 0.36}`}
          className="fill-none [stroke:hsl(var(--map-river))]"
          strokeWidth="18"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d={`M -10 ${H * 0.7} C 90 ${H * 0.74} 150 ${H * 0.64} 230 ${H * 0.69} S 340 ${H * 0.75} 380 ${H * 0.7}`}
          className="fill-none [stroke:hsl(var(--map-river))]"
          strokeWidth="14"
          strokeLinecap="round"
          opacity="0.6"
        />
        {DECOR.filter((d) => d.y < H - 20).map((d, i) => (
          <text key={i} x={d.x} y={d.y} fontSize={d.s} textAnchor="middle" dominantBaseline="middle">{d.e}</text>
        ))}
        {/* road */}
        <path d={fullRoad} className="fill-none [stroke:hsl(var(--map-road-edge))]" strokeWidth="30" strokeLinecap="round" />
        <path d={fullRoad} className="fill-none [stroke:hsl(var(--map-road))]" strokeWidth="24" strokeLinecap="round" />
        <path d={fullRoad} className="fill-none [stroke:hsl(var(--map-road-edge))]" strokeWidth="2" strokeDasharray="7 9" strokeLinecap="round" />
        {/* travelled part */}
        <motion.path
          d={travelled}
          className="fill-none stroke-primary"
          strokeWidth="8"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.4, ease: 'easeInOut', delay: 0.2 }}
        />
      </svg>

      {/* Stops (HTML so labels wrap and work in RTL) */}
      {journey.stages.map((s, i) => {
        const p = points[i];
        const isSel = selected === i;
        const labelSide = p.x < W / 2 ? 'start' : 'end';
        return (
          <div key={s.def.key} className="absolute" style={{ left: pct(p.x, W), top: pct(p.y, H) }}>
            {s.status === 'done' && (
              <div className="absolute -top-[54px] left-1/2 -translate-x-1/2 flex gap-0.5" aria-hidden="true">
                {[0, 1, 2].map((k) => (
                  <Star key={k} className={cn('w-4 h-4 fill-amber-400 text-amber-500 drop-shadow', k === 1 && '-mt-1.5')} />
                ))}
              </div>
            )}
            {s.status === 'current' && (
              <motion.div
                className="absolute -top-[78px] left-1/2 -translate-x-1/2 flex flex-col items-center"
                animate={{ y: [0, -5, 0] }}
                transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
              >
                <span className="whitespace-nowrap rounded-full bg-foreground text-background text-[11px] font-bold px-2.5 py-0.5 shadow">
                  {tr('journey.youAreHere')}
                </span>
                <span className="mt-1 w-9 h-9 rounded-full ring-[3px] ring-white shadow-lg overflow-hidden bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                  {avatarUrl ? <img src={avatarUrl} alt="" className="w-full h-full object-cover" /> : initials}
                </span>
              </motion.div>
            )}
            <button
              type="button"
              onClick={() => onSelect(i)}
              aria-pressed={isSel}
              aria-label={`${tr('journey.stage')} ${s.def.badge}: ${l(s.def.name)}`}
              className={cn(
                'absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 w-[78px] h-[78px] sm:w-[88px] sm:h-[88px] rounded-full flex items-center justify-center transition-transform duration-200 hover:scale-105 focus-visible:scale-105',
                'border-[5px] shadow-xl',
                s.status === 'done' && 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-white',
                s.status === 'skipped' && 'bg-gradient-to-br from-emerald-200 to-emerald-400 border-white/80',
                s.status === 'current' && 'bg-gradient-to-br from-[hsl(var(--primary))] to-[hsl(var(--primary)/0.8)] border-white',
                s.status === 'upcoming' && 'bg-card border-white/90',
                isSel && 'ring-4 ring-offset-2 ring-offset-transparent ring-foreground/70',
              )}
            >
              {s.status === 'current' && (
                <span className="absolute inset-[-10px] rounded-full border-4 border-primary/40 animate-ping [animation-duration:2.2s]" />
              )}
              <span className={cn('text-3xl sm:text-4xl leading-none', s.status === 'upcoming' && 'grayscale-[40%] opacity-90')}>
                {s.def.emoji}
              </span>
              {(s.status === 'done' || s.status === 'skipped') && (
                <span className="absolute -bottom-1 -end-1 w-7 h-7 rounded-full bg-white text-emerald-600 shadow flex items-center justify-center">
                  <Check className="w-4 h-4" strokeWidth={3} />
                </span>
              )}
            </button>
            {/* label */}
            <button
              type="button"
              onClick={() => onSelect(i)}
              className={cn(
                'absolute top-0 -translate-y-1/2 w-[132px] sm:w-[150px] rounded-2xl bg-card/95 backdrop-blur px-3 py-2 shadow-md border border-border/60 text-start',
                labelSide === 'start' ? 'left-[52px] sm:left-[58px]' : 'right-[52px] sm:right-[58px]',
                isSel && 'border-primary ring-1 ring-primary',
              )}
              tabIndex={-1}
            >
              <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {tr('journey.stage')} {s.def.badge} · {tr(`journey.status.${s.status}`)}
              </span>
              <span className="block text-sm font-bold leading-tight">{l(s.def.name)}</span>
              <span className="mt-1.5 block h-1.5 rounded-full bg-muted overflow-hidden">
                <span
                  className={cn('block h-full rounded-full', s.status === 'current' ? 'bg-primary' : 'bg-emerald-500')}
                  style={{ width: `${s.status === 'skipped' ? 100 : s.pct}%` }}
                />
              </span>
            </button>
          </div>
        );
      })}

      {/* Goal */}
      <div className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center" style={{ left: pct(goal.x, W), top: pct(goal.y, H) }}>
        <span className="text-4xl drop-shadow">🏁</span>
        <span className="mt-1 rounded-full bg-card/95 px-3 py-1 text-xs font-bold shadow border border-border/60 whitespace-nowrap">
          {l({ es: '¡Hablas hebreo!', he: 'מדברים עברית!', en: 'You speak Hebrew!' })}
        </span>
      </div>
    </div>
  );
}
