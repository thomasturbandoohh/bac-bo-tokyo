import { useEffect, useState, useSyncExternalStore } from "react";

import { Emoji, EmojiText } from "@/components/Emoji";
import { dismissPopup, getPopup, subscribePopups, type PopupTone } from "@/lib/popups";
import { cn } from "@/lib/utils";

const LINE: Record<PopupTone, string> = {
  win: "bg-success",
  tie: "bg-tie",
  gale: "bg-player",
  loss: "bg-banker",
  lock: "bg-banker",
  maintenance: "bg-tie",
};

const VISIBLE_MS = 4000;
const EXIT_MS = 380;

export function PopupHost() {
  const popup = useSyncExternalStore(subscribePopups, getPopup, () => null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!popup) return;
    setLeaving(false);
    const out = window.setTimeout(() => setLeaving(true), VISIBLE_MS);
    const gone = window.setTimeout(() => dismissPopup(popup.id), VISIBLE_MS + EXIT_MS);
    return () => {
      window.clearTimeout(out);
      window.clearTimeout(gone);
    };
  }, [popup]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
      role="status"
      aria-live="assertive"
    >
      {popup && (
        <div
          key={popup.id}
          data-testid="popup"
          className={cn(
            "glass pointer-events-auto w-full max-w-sm overflow-hidden rounded-2xl",
            leaving ? "animate-popup-out" : "animate-popup-in",
          )}
        >
          <div className="flex items-center gap-3.5 px-4 py-3.5">
            <Emoji char={popup.emoji} size={40} />
            <div className="min-w-0">
              <p className="font-display text-base font-bold leading-tight">{popup.title}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                <EmojiText text={popup.description} size={14} />
              </p>
            </div>
          </div>
          <div className="h-[2px] w-full bg-foreground/5">
            <div
              className={cn("h-full animate-drain", LINE[popup.tone])}
              style={{ "--drain": `${VISIBLE_MS}ms` } as React.CSSProperties}
            />
          </div>
        </div>
      )}
    </div>
  );
}
