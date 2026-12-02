import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Compass, Loader2, Map as MapIcon, Sparkles, CalendarRange } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useJourney } from '@/hooks/useJourney';
import { useP2 } from '@/lib/portal2/i18n';
import { PLACEMENT_QUESTIONS, placementStage, storePlacement } from '@/lib/portal2/placement';
import { STAGES } from '@/lib/portal2/journey';
import { fetchWelcomeSeen, storeWelcomeSeen, startPortal2Tour, type WelcomeStart } from '@/lib/portal2/events';
import rominaPhoto from '@/assets/romina.jpg';
import { cn } from '@/lib/utils';

type Step = 'intro' | 'quiz' | 'building' | 'result';

/**
 * First visit to Portal 2.0:
 *   intro → (new student) quiz → result → map + guided tour
 *   intro → (student with progress) result from what they watched → map + tour
 * Re-openable from the help menu ("Descubrir mi nivel").
 */
export function Portal2Welcome() {
  const { user, profile, tenantProfile } = useAuth();
  const { tr, l } = useP2();
  const navigate = useNavigate();
  const { journey } = useJourney();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('intro');
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [resultStage, setResultStage] = useState<number | null>(null);
  const [fromProgress, setFromProgress] = useState(false);
  const journeyRef = useRef(journey);
  journeyRef.current = journey;

  const firstName = ((tenantProfile?.full_name || profile?.full_name || '').trim().split(' ')[0]) || '';

  // Auto-open once per user.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchWelcomeSeen(user.id).then((seen) => {
      if (cancelled || seen) return;
      setStep('intro');
      setOpen(true);
    });
    return () => { cancelled = true; };
  }, [user]);

  // Open on demand (help menu / map CTA).
  useEffect(() => {
    const handler = (e: Event) => {
      const start = (e as CustomEvent<WelcomeStart>).detail;
      setAnswers({});
      setQIndex(0);
      // Students with real progress are placed by what they watched — the
      // questionnaire is only for brand-new students.
      const j = journeyRef.current;
      if (start === 'quiz' && j?.hasAnyProgress) {
        setResultStage(j.currentIndex);
        setFromProgress(true);
        setStep('result');
      } else {
        setStep(start === 'quiz' ? 'quiz' : 'intro');
      }
      setOpen(true);
    };
    window.addEventListener('portal2:welcome', handler);
    return () => window.removeEventListener('portal2:welcome', handler);
  }, []);

  const close = () => {
    if (user) void storeWelcomeSeen(user.id);
    setOpen(false);
  };

  const afterIntro = () => {
    if (journey?.hasAnyProgress) {
      setResultStage(journey.currentIndex);
      setFromProgress(true);
      setStep('building');
      setTimeout(() => setStep('result'), 1100);
    } else {
      setStep('quiz');
    }
  };

  const answer = (optionIndex: number) => {
    const q = PLACEMENT_QUESTIONS[qIndex];
    const next = { ...answers, [q.id]: optionIndex };
    setAnswers(next);
    if (qIndex < PLACEMENT_QUESTIONS.length - 1) {
      setQIndex(qIndex + 1);
      return;
    }
    const stage = placementStage(next);
    if (user) {
      void storePlacement(user.id, { stage, goal: next.goal ?? null, answeredAt: new Date().toISOString() });
    }
    setResultStage(stage);
    setFromProgress(false);
    setStep('building');
    setTimeout(() => setStep('result'), 1300);
  };

  const finish = () => {
    close();
    navigate('/mi-camino');
    setTimeout(() => startPortal2Tour(), 900);
  };

  const q = PLACEMENT_QUESTIONS[qIndex];
  const stage = resultStage !== null ? STAGES[Math.min(resultStage, STAGES.length - 1)] : null;

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <DialogContent className="max-w-lg p-0 overflow-hidden gap-0 border-0">
        <DialogTitle className="sr-only">Portal 2.0</DialogTitle>
        <DialogDescription className="sr-only">{tr('welcome.body')}</DialogDescription>
        <AnimatePresence mode="wait">
          {step === 'intro' && (
            <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="relative h-44 overflow-hidden" style={{ backgroundImage: 'var(--gradient-hero)' }}>
                <div className="absolute inset-0 opacity-30 [background:radial-gradient(circle_at_20%_20%,white,transparent_40%),radial-gradient(circle_at_80%_60%,white,transparent_35%)]" />
                <img src={rominaPhoto} alt="Romina Glatstein" className="absolute bottom-0 end-14 h-40 w-32 object-cover object-top rounded-t-[60px] ring-4 ring-white/40" />
                <span className="absolute top-4 start-5 rounded-full bg-white/90 text-primary text-xs font-extrabold px-3 py-1 tracking-wide">
                  ✨ {tr('welcome.badge')} · Portal 2.0
                </span>
              </div>
              <div className="p-6">
                <h2 className="text-2xl font-extrabold leading-tight">{tr('welcome.title', { name: firstName })}</h2>
                <p className="mt-2 text-muted-foreground">{tr('welcome.body')}</p>
                <div className="mt-5 grid grid-cols-3 gap-2">
                  {[
                    { icon: MapIcon, label: tr('welcome.feature.map') },
                    { icon: Compass, label: tr('welcome.feature.guide') },
                    { icon: CalendarRange, label: tr('welcome.feature.plan') },
                  ].map((f) => (
                    <div key={f.label} className="rounded-2xl bg-secondary/70 p-3 text-center">
                      <f.icon className="w-6 h-6 mx-auto text-primary" />
                      <p className="mt-1.5 text-xs font-semibold leading-tight">{f.label}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-6 flex items-center justify-between gap-3">
                  <Button variant="ghost" onClick={close}>{tr('welcome.later')}</Button>
                  <Button size="lg" onClick={afterIntro} className="px-8">{tr('welcome.next')} 🚀</Button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 'quiz' && q && (
            <motion.div key={`q-${q.id}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} className="p-6">
              {qIndex === 0 && <p className="text-sm text-muted-foreground mb-4">{tr('welcome.quizIntro')}</p>}
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground pe-8">
                <span>{tr('welcome.question', { i: qIndex + 1, n: PLACEMENT_QUESTIONS.length })}</span>
                {qIndex > 0 && (
                  <button onClick={() => setQIndex(qIndex - 1)} className="inline-flex items-center gap-1 hover:text-foreground">
                    <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" /> {tr('welcome.back')}
                  </button>
                )}
              </div>
              <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={false}
                  animate={{ width: `${((qIndex + 1) / PLACEMENT_QUESTIONS.length) * 100}%` }}
                />
              </div>
              <h3 className="mt-5 text-xl font-bold leading-snug">{l(q.prompt)}</h3>
              {q.hebrew && (
                <p dir="rtl" className="mt-3 rounded-2xl bg-secondary/60 py-4 text-center text-3xl font-bold tracking-wide">{q.hebrew}</p>
              )}
              <div className="mt-5 grid gap-2.5">
                {q.options.map((o, i) => {
                  const isHebrew = /[֐-׿]/.test(l(o.label)) && !/[a-zA-Z]/.test(l(o.label));
                  return (
                    <button
                      key={i}
                      onClick={() => answer(i)}
                      className={cn(
                        'w-full rounded-2xl border-2 border-border px-4 py-3.5 text-start font-semibold transition-all hover:border-primary hover:bg-primary/5 active:scale-[0.99]',
                        answers[q.id] === i && 'border-primary bg-primary/10',
                        isHebrew && 'text-2xl text-center',
                      )}
                      dir={isHebrew ? 'rtl' : undefined}
                    >
                      {l(o.label)}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 'building' && (
            <motion.div key="building" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-10 flex flex-col items-center text-center">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="mt-4 font-semibold">{tr('welcome.analyzing')}</p>
            </motion.div>
          )}

          {step === 'result' && stage && (
            <motion.div key="result" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <div className="p-6 text-white text-center" style={{ backgroundImage: 'var(--gradient-hero)' }}>
                <p className="text-sm font-semibold opacity-90 flex items-center justify-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> {tr('welcome.resultTitle')}
                </p>
                <motion.div
                  initial={{ scale: 0.5, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                  className="mx-auto mt-3 w-24 h-24 rounded-full bg-white/20 border-4 border-white flex items-center justify-center text-5xl"
                >
                  {stage.emoji}
                </motion.div>
                <p className="mt-3 text-sm opacity-90">{tr('welcome.resultNow')}</p>
                <h3 className="text-2xl font-extrabold">{tr('journey.stage')} {stage.badge}: {l(stage.name)}</h3>
              </div>
              <div className="p-6">
                {fromProgress && <p className="text-sm text-muted-foreground mb-3">{tr('welcome.analyzedProgress')}</p>}
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr('journey.outcome')}</p>
                <p className="mt-1 font-semibold">{l(stage.outcome)}</p>
                <p className="mt-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">{tr('journey.life')}</p>
                <p className="mt-1">{l(stage.lifeImpact)}</p>
                <Button size="lg" className="mt-6 w-full" onClick={finish}>
                  <MapIcon className="w-4 h-4 me-2" /> {tr('welcome.seeMap')}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
