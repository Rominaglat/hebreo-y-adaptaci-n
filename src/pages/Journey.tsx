import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { format, type Locale } from 'date-fns';
import { es, he, enUS } from 'date-fns/locale';
import { ArrowRight, CalendarClock, Compass, Flag, HeartHandshake, Loader2, Search, Sparkles, Target, X } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useJourney } from '@/hooks/useJourney';
import { JourneyMap } from '@/components/portal2/JourneyMap';
import { UpcomingLives } from '@/components/portal2/UpcomingLives';
import GoalWidget from '@/components/GoalWidget';
import { useP2 } from '@/lib/portal2/i18n';
import { openPortal2Welcome } from '@/lib/portal2/events';
import type { CourseProgress, StageProgress } from '@/lib/portal2/journey';
import { cn } from '@/lib/utils';

interface StudentOption { id: string; full_name: string; email: string }

function CourseRow({ c, tr }: { c: CourseProgress; tr: ReturnType<typeof useP2>['tr'] }) {
  const label = c.pct >= 100 ? tr('journey.review') : c.done > 0 ? tr('journey.continue') : tr('journey.start');
  return (
    <Link
      to={`/courses/${c.id}`}
      className="group flex items-center gap-3 rounded-2xl border border-border/60 bg-background/60 p-2.5 hover:border-primary/50 hover:bg-primary/5 transition-colors"
    >
      <div className="w-14 h-14 rounded-xl overflow-hidden bg-muted flex-shrink-0">
        {c.thumbnailUrl ? <img src={c.thumbnailUrl} alt="" className="w-full h-full object-cover" loading="lazy" /> : null}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold leading-tight line-clamp-2">{c.title}</p>
        {c.subtitle && <p className="text-xs text-muted-foreground leading-tight mt-0.5">{c.subtitle}</p>}
        <div className="mt-1.5 flex items-center gap-2">
          <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full bg-primary" style={{ width: `${c.pct}%` }} />
          </div>
          <span className="text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">
            {tr('journey.lessons', { done: c.done, total: c.total })}
          </span>
        </div>
      </div>
      <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-primary group-hover:gap-1.5 transition-all">
        {label} <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
      </span>
    </Link>
  );
}

function StagePanel({ s, dateLocale }: { s: StageProgress; dateLocale: Locale }) {
  const { tr, l } = useP2();
  return (
    <motion.div
      key={s.def.key}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <Card className="border-border/60 shadow-lg overflow-hidden">
        <div className="relative p-5 text-white" style={{ backgroundImage: 'var(--gradient-hero)' }}>
          <div className="flex items-center gap-3">
            <span className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur flex items-center justify-center text-3xl">{s.def.emoji}</span>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest opacity-90">
                {tr('journey.stage')} {s.def.badge} · {tr(`journey.status.${s.status}`)}
              </p>
              <h3 className="text-2xl font-extrabold leading-tight">{l(s.def.name)}</h3>
            </div>
          </div>
          <div className="mt-4 h-2 rounded-full bg-white/25 overflow-hidden">
            <div className="h-full rounded-full bg-white" style={{ width: `${s.status === 'skipped' ? 100 : s.pct}%` }} />
          </div>
          <p className="mt-1.5 text-xs opacity-90">{tr('journey.lessons', { done: s.done, total: s.total })}</p>
        </div>
        <CardContent className="p-5 space-y-4">
          <div className="flex gap-3">
            <Target className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr('journey.outcome')}</p>
              <p className="font-semibold mt-0.5">{l(s.def.outcome)}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <HeartHandshake className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr('journey.life')}</p>
              <p className="mt-0.5">{l(s.def.lifeImpact)}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <CalendarClock className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr('journey.time')}</p>
              <p className="mt-0.5">
                {tr('journey.weeks', { n: s.weeks })}
                {s.plannedEnd && (s.status === 'current' || s.status === 'upcoming') && (
                  <span className="text-muted-foreground"> · {tr('journey.finishBy', { d: format(s.plannedEnd, 'd MMM', { locale: dateLocale }) })}</span>
                )}
              </p>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">{tr('journey.courses')}</p>
            <div className="space-y-2">
              {s.courses.map((c) => <CourseRow key={c.key} c={c} tr={tr} />)}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function Journey() {
  const { tr, l, lang } = useP2();
  const { profile, isAdmin, isSuperAdmin, isInstructor } = useAuth();
  const isStaff = isAdmin || isSuperAdmin || isInstructor;
  const [viewing, setViewing] = useState<StudentOption | null>(null);
  const { journey, loading, error } = useJourney(viewing?.id);
  const [selected, setSelected] = useState<number | null>(null);
  const dateLocale = lang === 'he' ? he : lang === 'es' ? es : enUS;

  // Default selection: the current stage.
  useEffect(() => {
    if (journey) setSelected(Math.min(journey.currentIndex, journey.stages.length - 1));
  }, [journey?.currentIndex, viewing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Staff: pick a student to preview their map.
  const [query, setQuery] = useState('');
  const [students, setStudents] = useState<StudentOption[]>([]);
  useEffect(() => {
    if (!isStaff) return;
    (async () => {
      const { data: roles } = await supabase.from('user_roles').select('user_id, role').eq('role', 'student');
      const ids = (roles ?? []).filter((r) => r.role === 'student').map((r) => r.user_id);
      if (!ids.length) return;
      const { data } = await supabase.from('profiles').select('id, full_name, email').in('id', ids);
      setStudents((data ?? []).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '')));
    })();
  }, [isStaff]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return students.filter((s) => `${s.full_name} ${s.email}`.toLowerCase().includes(q)).slice(0, 8);
  }, [query, students]);

  if (loading) {
    return <div className="flex justify-center py-24"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;
  }
  if (error || !journey) {
    return <p className="text-center text-muted-foreground py-24">{error}</p>;
  }

  const n = journey.stages.length;
  const current = journey.currentIndex < n ? journey.stages[journey.currentIndex] : null;
  const target = journey.planTargetIndex < n ? journey.stages[journey.planTargetIndex] : null;
  const sel = journey.stages[selected ?? 0];
  const name = viewing?.full_name || profile?.full_name || '';
  const initials = name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  const showPlacementCta = !viewing && !journey.hasAnyProgress;
  const nextCourse = current?.courses.find((c) => c.pct < 100) ?? null;

  return (
    <div className="space-y-6 pb-10">
      {/* Staff: view a student's map */}
      {isStaff && (
        <Card className="border-dashed border-border">
          <CardContent className="p-4">
            {viewing ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm">
                  {tr('journey.viewingStudent')} <span className="font-bold">{viewing.full_name}</span>
                  <span className="text-muted-foreground"> · {viewing.email}</span>
                </p>
                <Button variant="outline" size="sm" onClick={() => setViewing(null)}>
                  <X className="w-4 h-4 me-1" /> {tr('journey.backToMine')}
                </Button>
              </div>
            ) : (
              <div className="relative">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">{tr('journey.viewStudent')}</p>
                <div className="relative">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('journey.searchStudent')} className="ps-9" />
                </div>
                {matches.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full rounded-xl border border-border bg-popover shadow-lg overflow-hidden">
                    {matches.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => { setViewing(m); setQuery(''); }}
                        className="w-full text-start px-3 py-2 text-sm hover:bg-muted"
                      >
                        <span className="font-semibold">{m.full_name}</span>
                        <span className="text-muted-foreground"> · {m.email}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Summary */}
      <div className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-xl" style={{ backgroundImage: 'var(--gradient-hero)' }}>
        <div className="absolute -top-16 -end-16 w-56 h-56 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold opacity-90"><Compass className="w-4 h-4" /> {tr('journey.title')}</p>
            {current ? (
              <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-tight">
                {tr('journey.youAreIn')} {current.def.badge}: {l(current.def.name)} {current.def.emoji}
              </h2>
            ) : (
              <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold leading-tight">{tr('journey.allDone')}</h2>
            )}
            <p className="mt-2 opacity-90 max-w-xl">{tr('journey.subtitle')}</p>
            {!viewing && nextCourse && (
              <Button asChild size="lg" variant="secondary" className="mt-4 rounded-full bg-white text-neutral-900 hover:bg-white/90 hover:text-neutral-900 shadow-md max-w-full">
                <Link to={`/courses/${nextCourse.id}`}>
                  <span className="truncate">{tr(nextCourse.done > 0 ? 'journey.continue' : 'journey.start')}: {nextCourse.title}{nextCourse.subtitle ? ` · ${nextCourse.subtitle}` : ''}</span>
                  <ArrowRight className="w-4 h-4 ms-1.5 shrink-0 rtl:rotate-180" />
                </Link>
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-3 min-w-[150px]">
              <p className="text-xs opacity-85 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" /> {tr('journey.lessonsDone', { n: journey.totalDone })}</p>
              {current && <p className="text-2xl font-extrabold mt-0.5 tabular-nums">{current.pct}%</p>}
            </div>
            {target && current && (
              <div className="rounded-2xl bg-white/15 backdrop-blur px-4 py-3 min-w-[170px]">
                <p className="text-xs opacity-85 flex items-center gap-1"><Flag className="w-3.5 h-3.5" /> {tr('journey.inThreeMonths')}</p>
                <p className="text-lg font-extrabold mt-0.5">{target.def.emoji} {tr('journey.stage')} {target.def.badge} · {l(target.def.name)}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {showPlacementCta && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <p className="font-semibold">{tr('journey.placementCta')}</p>
            <Button onClick={() => openPortal2Welcome('quiz')} className="shrink-0">{tr('journey.placementButton')}</Button>
          </CardContent>
        </Card>
      )}

      {/* Map + stage details */}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
        <div data-tour="journey-map" className="max-w-[460px] w-full mx-auto">
          <JourneyMap
            journey={journey}
            selected={selected ?? 0}
            onSelect={setSelected}
            avatarUrl={viewing ? null : profile?.avatar_url}
            initials={initials}
          />
        </div>
        <div className="lg:sticky lg:top-2 space-y-6">
          <AnimatePresence mode="wait">{sel && <StagePanel s={sel} dateLocale={dateLocale} />}</AnimatePresence>

          {/* 3-month plan */}
          <Card className="border-border/60">
            <CardContent className="p-5">
              <p className="font-bold">{tr('journey.plan')}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{tr(journey.paceIsPersonal ? 'journey.planHint' : 'journey.planHintDefault')}</p>
              <ol className="mt-4 space-y-3">
                {journey.stages.filter((s) => s.status === 'current' || s.status === 'upcoming').map((s) => (
                  <li key={s.def.key} className={cn('flex items-center gap-3', !s.inPlan && 'opacity-45')}>
                    <span className={cn(
                      'w-9 h-9 rounded-full flex items-center justify-center text-lg flex-shrink-0',
                      s.status === 'current' ? 'bg-primary/15 ring-2 ring-primary' : 'bg-muted',
                    )}>{s.def.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{tr('journey.stage')} {s.def.badge} · {l(s.def.name)}</p>
                      {s.plannedEnd && (
                        <p className="text-xs text-muted-foreground">{tr('journey.finishBy', { d: format(s.plannedEnd, 'd MMMM', { locale: dateLocale }) })}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Next live classes + weekly goal (moved from the old dashboard) */}
      {!viewing && (
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <UpcomingLives />
          <GoalWidget />
        </div>
      )}

      {/* Extras */}
      {journey.extras.length > 0 && (
        <div>
          <h3 className="text-lg font-bold">{tr('journey.extras')}</h3>
          <p className="text-sm text-muted-foreground">{tr('journey.extrasHint')}</p>
          <div className="mt-3 grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {journey.extras.map((c) => <CourseRow key={c.key} c={c} tr={tr} />)}
          </div>
        </div>
      )}
    </div>
  );
}
