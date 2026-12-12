import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import PathFinderQuizDialog from "./PathFinderQuizDialog";

interface Ctx {
  open: () => void;
}

const QuizContext = createContext<Ctx | null>(null);

/**
 * A link can open the guide straight away: `/?quiz=open` (also `/?quiz`) takes someone to the
 * homepage and opens Find Your Next shIFt without a click (PPS Admin, 2026-12-12: "Can you generate
 * a link/url that would take someone to the homepage but auto open the find your shift quiz").
 *
 * The address keeps the parameter so the link stays shareable straight from the address bar; it
 * clears itself as soon as the visitor moves to another page, and closing the guide leaves it closed.
 */
export const QUIZ_AUTO_OPEN_PARAM = "quiz";

export function wantsAutoOpen(value: string | null): boolean {
  return value === "open" || value === "";
}

export function PathFinderQuizProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);
  const [searchParams] = useSearchParams();
  const autoOpened = useRef(false);

  useEffect(() => {
    if (!wantsAutoOpen(searchParams.get(QUIZ_AUTO_OPEN_PARAM))) {
      // The parameter is gone (the visitor moved on), so a later link with it should open again.
      autoOpened.current = false;
      return;
    }
    if (autoOpened.current) return;
    autoOpened.current = true;
    setOpen(true);
  }, [searchParams]);

  return (
    <QuizContext.Provider value={{ open }}>
      {children}
      <PathFinderQuizDialog open={isOpen} onOpenChange={setOpen} />
    </QuizContext.Provider>
  );
}

export function usePathFinderQuiz(): Ctx {
  const ctx = useContext(QuizContext);
  if (!ctx) return { open: () => console.warn("PathFinderQuizProvider not mounted") };
  return ctx;
}
