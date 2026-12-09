import { useEffect, useState } from "react";
import { useCountUp } from "@/hooks/useCountUp";

/**
 * A figure in a running tally that counts up from zero as it scrolls into view
 * (PPS Admin, 2026-12-09: "animated/counting up tally").
 *
 * The finished figure is always in the DOM for screen readers, and a visitor
 * who asks for no motion sees it at once instead of the count.
 */
export default function StatCounter({
  end,
  prefix = "",
  suffix = "",
  delay = 0,
  duration = 2200,
}: {
  end: number;
  prefix?: string;
  suffix?: string;
  delay?: number;
  duration?: number;
}) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const { value, ref } = useCountUp({ end, duration, delay });

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReducedMotion(mediaQuery.matches);
    onChange();
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
  }, []);

  const shown = reducedMotion ? end : value;
  const text = `${prefix}${shown.toLocaleString("en-US")}${suffix}`;
  const final = `${prefix}${end.toLocaleString("en-US")}${suffix}`;

  return (
    <div ref={ref}>
      <span aria-hidden="true" data-testid="stat-animated">
        {text}
      </span>
      <span className="sr-only" data-testid="stat-final">
        {final}
      </span>
    </div>
  );
}
