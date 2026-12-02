import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Map as MapIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useJourney } from '@/hooks/useJourney';
import { useP2 } from '@/lib/portal2/i18n';
import { cn } from '@/lib/utils';

/** Dashboard teaser: a mini version of the stage map with the next step. */
export function JourneyCard() {
  const { tr, l } = useP2();
  const { journey } = useJourney();
  if (!journey) return null;
  const n = journey.stages.length;
  const current = journey.currentIndex < n ? journey.stages[journey.currentIndex] : null;
  const nextCourse = current?.courses.find((c) => c.pct < 100);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.05 }}>
      <Card className="overflow-hidden border-border/60 shadow-md">
        <CardContent className="p-0">
          <div className="grid md:grid-cols-[1fr_auto]">
            <div className="p-5 sm:p-6">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                <MapIcon className="w-4 h-4" /> {tr('dash.journeyTitle')}
              </p>
              <h2 className="mt-1.5 text-xl sm:text-2xl font-extrabold leading-tight">
                {current
                  ? `${current.def.emoji} ${tr('journey.stage')} ${current.def.badge}: ${l(current.def.name)}`
                  : tr('journey.allDone')}
              </h2>
              {current && <p className="mt-1 text-sm text-muted-foreground">{l(current.def.outcome)}</p>}

              {/* Mini map */}
              <div className="mt-5 flex items-center" dir="ltr">
                {journey.stages.map((s, i) => (
                  <div key={s.def.key} className="flex items-center flex-1 last:flex-none">
                    <div
                      className={cn(
                        'relative w-10 h-10 rounded-full flex items-center justify-center text-lg border-[3px] shadow-sm flex-shrink-0',
                        (s.status === 'done' || s.status === 'skipped') && 'bg-emerald-500 border-emerald-200',
                        s.status === 'current' && 'bg-primary border-primary/30 ring-4 ring-primary/20',
                        s.status === 'upcoming' && 'bg-muted border-border',
                      )}
                      title={`${tr('journey.stage')} ${s.def.badge}: ${l(s.def.name)}`}
                    >
                      {s.status === 'done' || s.status === 'skipped' ? <Check className="w-5 h-5 text-white" strokeWidth={3} /> : <span>{s.def.emoji}</span>}
                    </div>
                    {i < n - 1 && (
                      <div className="h-1.5 flex-1 mx-1 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: s.status === 'done' || s.status === 'skipped' ? '100%' : s.status === 'current' ? `${s.pct}%` : '0%' }}
                        />
                      </div>
                    )}
                  </div>
                ))}
                <span className="ms-2 text-xl">🏁</span>
              </div>
              {current && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {tr('journey.lessons', { done: current.done, total: current.total })} · {current.pct}%
                </p>
              )}
            </div>
            <div className="flex flex-col justify-center gap-2 p-5 sm:p-6 md:w-72 bg-gradient-to-br from-primary/10 via-secondary/40 to-accent/10 border-t md:border-t-0 md:border-s border-border/60">
              {nextCourse && (
                <Link to={`/courses/${nextCourse.id}`} className="group flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-muted flex-shrink-0">
                    {nextCourse.thumbnailUrl && <img src={nextCourse.thumbnailUrl} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{tr('journey.continue')}</p>
                    <p className="text-sm font-semibold leading-tight line-clamp-2 group-hover:text-primary">{nextCourse.title}</p>
                    {nextCourse.subtitle && <p className="text-xs text-muted-foreground">{nextCourse.subtitle}</p>}
                  </div>
                </Link>
              )}
              <Button asChild className="mt-1">
                <Link to="/mi-camino">
                  {tr('dash.journeyCta')} <ArrowRight className="w-4 h-4 ms-1.5 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
