import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Calendar, Check, Clock, ExternalLink, Link as LinkIcon, MapPin, Users } from 'lucide-react';
import { format } from 'date-fns';
import { he, enUS, es } from 'date-fns/locale';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface UpcomingEvent {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  meeting_url: string | null;
  rsvp_count: number;
  user_rsvped: boolean;
}

/**
 * Portal 2.0 — the next live classes with RSVP, moved here from the old
 * dashboard (same queries and behaviour as before).
 */
export function UpcomingLives() {
  const { user, isAdmin } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<UpcomingEvent | null>(null);
  const [eventDetailOpen, setEventDetailOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('events')
        .select('id, title, description, start_time, end_time, location, meeting_url')
        .gte('start_time', new Date().toISOString())
        .order('start_time', { ascending: true })
        .limit(3);
      if (!data || data.length === 0) {
        if (!cancelled) setUpcomingEvents([]);
        return;
      }
      const withRsvp: UpcomingEvent[] = await Promise.all(
        data.map(async (event) => {
          const { count } = await supabase
            .from('event_rsvps')
            .select('*', { count: 'exact', head: true })
            .eq('event_id', event.id);
          const { data: userRsvp } = await supabase
            .from('event_rsvps')
            .select('id')
            .eq('event_id', event.id)
            .eq('user_id', user.id)
            .maybeSingle();
          return { ...event, rsvp_count: count || 0, user_rsvped: !!userRsvp } as UpcomingEvent;
        }),
      );
      if (!cancelled) setUpcomingEvents(withRsvp);
    })().catch((error) => console.error('Error fetching upcoming events:', error));
    return () => { cancelled = true; };
  }, [user]);

  const formatEventTime = (startTime: string, endTime: string) => {
    const start = new Date(startTime);
    const end = new Date(endTime);
    return `${format(start, 'HH:mm')} - ${format(end, 'HH:mm')}`;
  };

  const dateLocale = language === 'he' ? he : language === 'es' ? es : enUS;
  const dateLocaleString = language === 'he' ? 'he-IL' : language === 'es' ? 'es-ES' : 'en-US';
  const longDateFormat = language === 'he' ? 'EEEE, d בMMMM yyyy' : language === 'es' ? "EEEE, d 'de' MMMM 'de' yyyy" : 'EEEE, MMMM d, yyyy';

  const handleRsvp = async (eventId: string, currentlyRsvped: boolean) => {
    if (!user) return;

    try {
      if (currentlyRsvped) {
        await supabase
          .from('event_rsvps')
          .delete()
          .eq('event_id', eventId)
          .eq('user_id', user.id);

        toast({ title: t('dashboard.unregisteredToast') });
      } else {
        await supabase
          .from('event_rsvps')
          .insert({ event_id: eventId, user_id: user.id });

        toast({
          title: t('dashboard.registeredToast'),
          description: t('dashboard.registeredToastDesc')
        });
      }

      // Update local state
      setUpcomingEvents(prev =>
        prev.map(e =>
          e.id === eventId
            ? {
              ...e,
              user_rsvped: !currentlyRsvped,
              rsvp_count: currentlyRsvped ? e.rsvp_count - 1 : e.rsvp_count + 1
            }
            : e
        )
      );

      // Also update selected event if open
      if (selectedEvent && selectedEvent.id === eventId) {
        setSelectedEvent({
          ...selectedEvent,
          user_rsvped: !currentlyRsvped,
          rsvp_count: currentlyRsvped ? selectedEvent.rsvp_count - 1 : selectedEvent.rsvp_count + 1
        });
      }
    } catch (error) {
      console.error('Error updating RSVP:', error);
      toast({
        title: t('common.error'),
        variant: 'destructive'
      });
    }
  };

  const cleanDescription = (description: string | null): string | null => {
    if (!description) return null;

    // Remove common Google Meet patterns
    const patterns = [
      /Über Google Meet teilnehmen:.*$/gms,
      /Join with Google Meet:.*$/gms,
      /הצטרף באמצעות Google Meet:.*$/gms,
      /Oder telefonisch:.*$/gms,
      /Or dial:.*$/gms,
      /Weitere Telefonnummern:.*$/gms,
      /More phone numbers:.*$/gms,
      /Weitere Informationen zu Meet:.*$/gms,
      /Learn more about Meet:.*$/gms,
      /https:\/\/meet\.google\.com\/[^\s]+/g,
      /https:\/\/tel\.meet\/[^\s]+/g,
      /\+\d{1,3}\s*\d{2,3}[-\s]\d{3}[-\s]\d{4}\s*PIN:?\s*\d+#?/g,
      /pin=\d+&hs=\d+/g,
      /https:\/\/support\.google\.com\/a\/users\/answer\/\d+/g,
    ];

    let cleaned = description;
    for (const pattern of patterns) {
      cleaned = cleaned.replace(pattern, '');
    }

    // Trim extra whitespace and newlines
    cleaned = cleaned.replace(/\n{3,}/g, '\n\n').trim();

    return cleaned || null;
  };

  const ArrowIcon = language === 'he' ? ArrowLeft : ArrowRight;

  return (
    <>
            <Card className="overflow-hidden min-w-0 border-border/60 shadow-sm hover:shadow-md transition-shadow duration-300">
              <CardHeader className="p-5 sm:p-6 w-full min-w-0 overflow-hidden">
                <CardTitle className="flex items-center gap-2.5 text-lg sm:text-xl tracking-tight w-full min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-accent/10 flex items-center justify-center flex-shrink-0">
                    <Calendar className="w-5 h-5 text-accent" />
                  </div>
                  <span className="truncate">{t('dashboard.upcomingEvents')}</span>
                </CardTitle>
                <CardDescription className="truncate mt-1">{t('dashboard.upcomingEventsDesc')}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 p-5 pt-0 sm:p-6 sm:pt-0">
                {upcomingEvents.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <div className="w-16 h-16 rounded-full bg-accent/10 flex items-center justify-center mb-3">
                      <Calendar className="w-8 h-8 text-accent/60" />
                    </div>
                    <p className="text-muted-foreground text-sm">{t('dashboard.noUpcomingEvents')}</p>
                  </div>
                ) : (
                  <div className="space-y-2.5 w-full min-w-0 overflow-hidden">
                    {upcomingEvents.map((event) => {
                      const eventDate = new Date(event.start_time);
                      const dayName = eventDate.toLocaleDateString(dateLocaleString, { weekday: 'short' });
                      const dayNum = eventDate.getDate();
                      const month = eventDate.toLocaleDateString(dateLocaleString, { month: 'short' });
                      const time = eventDate.toLocaleTimeString(dateLocaleString, { hour: '2-digit', minute: '2-digit' });

                      return (
                        <div
                          key={event.id}
                          className="flex items-center gap-2 sm:gap-4 p-3 rounded-xl border border-border/50 hover:bg-accent/5 hover:border-accent/30 transition-all duration-200 cursor-pointer overflow-hidden w-full min-w-0 group"
                          onClick={() => {
                            setSelectedEvent(event);
                            setEventDetailOpen(true);
                          }}
                        >
                          <div className="flex flex-col items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-gradient-to-br from-accent/15 to-accent/5 text-accent flex-shrink-0 group-hover:scale-105 transition-transform">
                            <span className="text-[10px] font-semibold uppercase tracking-wider">{dayName}</span>
                            <span className="text-xl font-bold leading-none">{dayNum}</span>
                            <span className="text-[9px] opacity-70 uppercase">{month}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{event.title}</p>
                            <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground w-full min-w-0">
                              <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="truncate">{time}</span>
                            </div>
                            {isAdmin && event.rsvp_count > 0 && (
                              <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground w-full min-w-0">
                                <Users className="w-3 h-3 flex-shrink-0" />
                                <span className="truncate">{event.rsvp_count} {t('calendar.participants')}</span>
                              </div>
                            )}
                          </div>
                          <Button
                            size="sm"
                            className="h-8 text-xs flex-shrink-0"
                            variant={event.user_rsvped ? "secondary" : "default"}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRsvp(event.id, event.user_rsvped);
                            }}
                          >
                            {event.user_rsvped ? (
                              <>
                                <Check className="w-3 h-3 mx-1" />
                                {t('calendar.attending')}
                              </>
                            ) : (
                              t('calendar.rsvp')
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <Button variant="outline" className="w-full mt-2" asChild>
                  <Link to="/calendar">
                    {t('dashboard.showCalendar')}
                    <ArrowIcon className="w-4 h-4 mx-2" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

        <Dialog open={eventDetailOpen} onOpenChange={setEventDetailOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
            {selectedEvent && (
              <>
                <DialogHeader className="flex-shrink-0">
                  <DialogTitle className="text-xl break-words leading-tight">{selectedEvent.title}</DialogTitle>
                  <DialogDescription>
                    {format(new Date(selectedEvent.start_time), longDateFormat, { locale: dateLocale })}
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-4 overflow-y-auto flex-1 min-h-0">
                  <div className="flex items-center gap-3 text-muted-foreground min-w-0">
                    <Clock className="w-5 h-5 flex-shrink-0" />
                    <span className="break-words">{formatEventTime(selectedEvent.start_time, selectedEvent.end_time)}</span>
                  </div>

                  {selectedEvent.location && (
                    <div className="flex items-start gap-3 text-muted-foreground min-w-0">
                      <MapPin className="w-5 h-5 flex-shrink-0 mt-0.5" />
                      <span className="break-words">{selectedEvent.location}</span>
                    </div>
                  )}

                  {selectedEvent.meeting_url && (
                    <div className="flex items-start gap-3 min-w-0">
                      <LinkIcon className="w-5 h-5 flex-shrink-0 text-muted-foreground mt-0.5" />
                      <a
                        href={selectedEvent.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline flex items-center gap-1 break-all min-w-0"
                      >
                        <span className="break-all">{t('calendar.joinMeeting')}</span>
                        <ExternalLink className="w-3 h-3 flex-shrink-0" />
                      </a>
                    </div>
                  )}

                  <div className="flex items-center gap-3 text-muted-foreground">
                    <Users className="w-5 h-5 flex-shrink-0" />
                    <span>{selectedEvent.rsvp_count} {t('calendar.participants')}</span>
                  </div>

                  {cleanDescription(selectedEvent.description) && (
                    <div className="pt-4 border-t">
                      <p className="text-muted-foreground whitespace-pre-wrap break-words">{cleanDescription(selectedEvent.description)}</p>
                    </div>
                  )}
                </div>

                <div className="flex gap-3 pt-4 flex-shrink-0 border-t mt-4">
                  {selectedEvent.meeting_url && (
                    <Button variant="outline" className="flex-1 min-w-0" asChild>
                      <a href={selectedEvent.meeting_url} target="_blank" rel="noopener noreferrer" className="truncate">
                        <ExternalLink className="w-4 h-4 mx-2 flex-shrink-0" />
                        <span className="truncate">{t('calendar.joinMeeting')}</span>
                      </a>
                    </Button>
                  )}
                  <Button
                    className="flex-1 min-w-0"
                    variant={selectedEvent.user_rsvped ? "secondary" : "default"}
                    onClick={() => handleRsvp(selectedEvent.id, selectedEvent.user_rsvped)}
                  >
                    {selectedEvent.user_rsvped ? (
                      <>
                        <Check className="w-4 h-4 mx-2 flex-shrink-0" />
                        <span className="truncate">{t('calendar.attending')}</span>
                      </>
                    ) : (
                      <span className="truncate">{t('calendar.rsvp')}</span>
                    )}
                  </Button>
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
    </>
  );
}
