import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useP2 } from '@/lib/portal2/i18n';
import { setPortal2Sidebar } from '@/lib/portal2/events';

interface TourStep {
  target: string; // data-tour value
  key: string;    // i18n prefix: tour.<key>.title / .body
  inSidebar?: boolean;
  emoji: string;
}

const STEPS: TourStep[] = [
  { target: 'nav-journey', key: 'journey', inSidebar: true, emoji: '🗺️' },
  { target: 'nav-courses', key: 'courses', inSidebar: true, emoji: '📚' },
  { target: 'nav-calendar', key: 'calendar', inSidebar: true, emoji: '🎥' },
  { target: 'nav-rooms', key: 'rooms', inSidebar: true, emoji: '👥' },
  { target: 'ai-chat', key: 'ai', emoji: '🤖' },
  { target: 'help', key: 'help', emoji: '🛟' },
];

const PAD = 8;
const CARD_W = 320;

function visibleRect(el: Element | null): DOMRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  if (r.right < 0 || r.left > window.innerWidth || r.bottom < 0 || r.top > window.innerHeight) return null;
  return r;
}

/**
 * Spotlight tour over the real UI ("click here for…"). Started from the
 * welcome flow and from the help menu (event "portal2:tour").
 */
export function GuidedTour() {
  const { tr } = useP2();
  const [active, setActive] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = STEPS[i];
  const isMobile = () => window.innerWidth < 1024;

  const end = useCallback(() => {
    setActive(false);
    if (isMobile()) setPortal2Sidebar(false);
  }, []);

  useEffect(() => {
    const start = () => { setI(0); setActive(true); };
    window.addEventListener('portal2:tour', start);
    return () => window.removeEventListener('portal2:tour', start);
  }, []);

  // Open/close the mobile sidebar depending on where the target lives.
  useEffect(() => {
    if (!active || !isMobile()) return;
    setPortal2Sidebar(!!step.inSidebar);
  }, [active, step]);

  // Track the target's position (it may animate in, scroll or resize).
  const lastKey = useRef('');
  useLayoutEffect(() => {
    if (!active) return;
    let raf = 0;
    const measure = () => {
      const r = visibleRect(document.querySelector(`[data-tour="${step.target}"]`));
      const key = r ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : 'none';
      if (key !== lastKey.current) {
        lastKey.current = key;
        setRect(r);
      }
      raf = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(raf);
  }, [active, step]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end();
      if (e.key === 'ArrowRight') setI((v) => Math.min(v + 1, STEPS.length - 1));
      if (e.key === 'ArrowLeft') setI((v) => Math.max(v - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, end]);

  if (!active) return null;

  const last = i === STEPS.length - 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Card placement: beside the target when there is room, else below/above,
  // else centred (target not on screen).
  let cardStyle: React.CSSProperties = { left: (vw - Math.min(CARD_W, vw - 32)) / 2, top: vh / 2 - 110 };
  if (rect) {
    const w = Math.min(CARD_W, vw - 32);
    if (rect.right + PAD + 16 + w < vw) {
      cardStyle = { left: rect.right + PAD + 16, top: Math.max(16, Math.min(rect.top - 10, vh - 230)) };
    } else if (rect.left - PAD - 16 - w > 0) {
      cardStyle = { left: rect.left - PAD - 16 - w, top: Math.max(16, Math.min(rect.top - 10, vh - 230)) };
    } else if (rect.bottom + 230 < vh) {
      cardStyle = { left: Math.max(16, Math.min(rect.left, vw - w - 16)), top: rect.bottom + PAD + 12 };
    } else {
      cardStyle = { left: Math.max(16, Math.min(rect.left, vw - w - 16)), top: Math.max(16, rect.top - PAD - 230) };
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[10000]" role="dialog" aria-modal="true" aria-label={tr(`tour.${step.key}.title`)}>
      {/* Dim layer with a hole over the target */}
      {rect ? (
        <motion.div
          className="absolute rounded-2xl pointer-events-none"
          initial={false}
          animate={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          style={{ boxShadow: '0 0 0 9999px rgba(20, 12, 8, 0.62), 0 0 0 3px hsl(var(--primary)), 0 0 24px 6px hsl(var(--primary) / 0.55)' }}
        />
      ) : (
        <div className="absolute inset-0 bg-[rgba(20,12,8,0.62)]" />
      )}
      {/* Clicks outside the card do nothing (keeps people on the guide) */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />

      <AnimatePresence mode="wait">
        <motion.div
          key={step.key}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="absolute rounded-2xl bg-card text-card-foreground shadow-2xl border border-border p-5"
          style={{ ...cardStyle, width: Math.min(CARD_W, vw - 32) }}
        >
          <button onClick={end} className="absolute top-3 end-3 p-1 rounded-md text-muted-foreground hover:bg-muted" aria-label={tr('tour.skip')}>
            <X className="w-4 h-4" />
          </button>
          <div className="text-3xl">{step.emoji}</div>
          <h3 className="mt-2 text-lg font-extrabold">{tr(`tour.${step.key}.title`)}</h3>
          <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{tr(`tour.${step.key}.body`)}</p>
          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="flex gap-1.5" aria-label={tr('tour.step', { i: i + 1, n: STEPS.length })}>
              {STEPS.map((_, k) => (
                <span key={k} className={`h-1.5 rounded-full transition-all ${k === i ? 'w-5 bg-primary' : 'w-1.5 bg-muted-foreground/30'}`} />
              ))}
            </div>
            <div className="flex gap-2">
              {i > 0 && <Button variant="ghost" size="sm" onClick={() => setI(i - 1)}>{tr('tour.prev')}</Button>}
              <Button size="sm" onClick={() => (last ? end() : setI(i + 1))}>{last ? tr('tour.done') : tr('tour.next')}</Button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>,
    document.body,
  );
}
