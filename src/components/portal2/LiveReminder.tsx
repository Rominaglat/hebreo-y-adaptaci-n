import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useJourney } from '@/hooks/useJourney';
import { useP2 } from '@/lib/portal2/i18n';
import { fetchWelcomeSeen } from '@/lib/portal2/events';
import { STAGES } from '@/lib/portal2/journey';
import { cn } from '@/lib/utils';

// Weekly live sessions by stage (Romina, 2026-12-10). Day: 2 = Tuesday, 4 = Thursday.
const EARLY = [ { day: 2, time: '20:00' }, { day: 4, time: '18:00' } ]; // stages A–B
const LATE = [ { day: 2, time: '20:00' }, { day: 4, time: '19:30' } ]; // stages C–D

/** Weekday (0 = Sunday) and "HH:MM" right now in Israel. */
function israelNow() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jerusalem', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
  return { day, hhmm: `${get('hour')}:${get('minute')}` };
}

/**
 * Reminder of the weekly lives, shown once per browser session to students
 * (not on their very first visit — the Portal 2.0 welcome comes first).
 */
export function LiveReminder({ enabled }: { enabled: boolean }) {
  const { user } = useAuth();
  const { tr, l } = useP2();
  const { journey } = useJourney();
  const [open, setOpen] = useState(false);

  const key = user ? `p2:live-reminder:${user.id}` : '';

  useEffect(() => {
    if (!enabled || !user || !journey || sessionStorage.getItem(key)) return;
    let cancelled = false;
    let timer: number | undefined;
    fetchWelcomeSeen(user.id).then((seen) => {
      if (cancelled || !seen) return;
      // Mark as shown only when it actually opens: if the effect re-runs
      // during the delay (journey reloads), the next run schedules it again.
      timer = window.setTimeout(() => {
        if (cancelled) return;
        sessionStorage.setItem(key, '1');
        setOpen(true);
      }, 1200);
    });
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [enabled, user, journey, key]);

  if (!journey) return null;
  const idx = Math.min(journey.currentIndex, STAGES.length - 1);
  const stage = STAGES[idx];
  const slots = idx <= 1 ? EARLY : LATE;

  // Which session comes next (from now, Israel time).
  const now = israelNow();
  const daysUntil = (s: { day: number; time: string }) => {
    let d = (s.day - now.day + 7) % 7;
    if (d === 0 && now.hhmm >= s.time) d = 7;
    return d;
  };
  const nextSlot = [...slots].sort((a, b) => daysUntil(a) - daysUntil(b))[0];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <div className="mx-auto mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <CalendarClock className="h-7 w-7" />
        </div>
        <DialogTitle className="text-center text-xl font-extrabold">{tr('live.title')}</DialogTitle>
        <DialogDescription className="text-center">
          {tr('live.body', { stage: `${stage.badge} · ${l(stage.name)} ${stage.emoji}` })}
        </DialogDescription>
        <div className="mt-2 space-y-2">
          {slots.map((s) => {
            const isNext = s === nextSlot;
            const today = daysUntil(s) === 0;
            return (
              <div
                key={s.day}
                className={cn(
                  'flex items-center justify-between rounded-2xl border px-4 py-3',
                  isNext ? 'border-primary bg-primary/10' : 'border-border',
                )}
              >
                <span className="font-semibold">
                  {tr(s.day === 2 ? 'live.tue' : 'live.thu')}
                  {today && <span className="ms-2 text-primary">· {tr('live.today')}</span>}
                </span>
                <span className="flex items-center gap-2">
                  {isNext && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                      {tr('live.next')}
                    </span>
                  )}
                  <span className="text-lg font-extrabold tabular-nums" dir="ltr">{s.time}</span>
                </span>
              </div>
            );
          })}
          <p className="text-center text-xs text-muted-foreground">{tr('live.israelTime')}</p>
        </div>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <Button className="flex-1" onClick={() => setOpen(false)}>{tr('live.ok')}</Button>
          <Button asChild variant="outline" className="flex-1" onClick={() => setOpen(false)}>
            <Link to="/calendar">{tr('live.calendar')}</Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
