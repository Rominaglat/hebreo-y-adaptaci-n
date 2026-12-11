import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleHelp, Compass, Map as MapIcon, PlayCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useP2 } from '@/lib/portal2/i18n';
import { openPortal2Video, openPortal2Welcome, startPortal2Tour } from '@/lib/portal2/events';
import { COMMUNITY_VIDEO_EMBED_URL } from '@/lib/portal2/config';

/** Always-visible "?" in the header: replay the guide, the video, the map. */
export function HelpMenu() {
  const { tr } = useP2();
  const navigate = useNavigate();
  const [videoOpen, setVideoOpen] = useState(false);

  useEffect(() => {
    const open = () => setVideoOpen(true);
    window.addEventListener('portal2:video', open);
    return () => window.removeEventListener('portal2:video', open);
  }, []);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            data-tour="help"
            className="gap-1.5 rounded-full px-3 text-primary hover:text-primary hover:bg-primary/10"
            aria-label={tr('help.button')}
          >
            <CircleHelp className="w-5 h-5" />
            <span className="hidden md:inline text-sm font-semibold">{tr('help.button')}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onClick={() => startPortal2Tour()} className="gap-2 py-2.5">
            <Compass className="w-4 h-4 text-primary" /> {tr('help.tour')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openPortal2Video()} className="gap-2 py-2.5">
            <PlayCircle className="w-4 h-4 text-primary" /> {tr('help.video')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => navigate('/mi-camino')} className="gap-2 py-2.5">
            <MapIcon className="w-4 h-4 text-primary" /> {tr('help.map')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openPortal2Welcome('quiz')} className="gap-2 py-2.5">
            <Sparkles className="w-4 h-4 text-primary" /> {tr('help.quiz')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={videoOpen} onOpenChange={setVideoOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{tr('help.video')}</DialogTitle>
            <DialogDescription className="sr-only">{tr('help.videoSoon')}</DialogDescription>
          </DialogHeader>
          {COMMUNITY_VIDEO_EMBED_URL ? (
            <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
              <iframe
                src={COMMUNITY_VIDEO_EMBED_URL}
                title={tr('help.video')}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="aspect-video w-full rounded-xl flex flex-col items-center justify-center text-center p-6 text-white" style={{ backgroundImage: 'var(--gradient-hero)' }}>
              <PlayCircle className="w-14 h-14 opacity-90" />
              <p className="mt-3 max-w-md font-semibold">{tr('help.videoSoon')}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
