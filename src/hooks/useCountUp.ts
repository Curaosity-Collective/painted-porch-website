import { useState, useEffect, useRef } from "react";

interface UseCountUpOptions {
  end: number;
  duration?: number; // ms
  startOnView?: boolean;
  delay?: number; // ms before the count begins, so several tallies can step in turn
}

export function useCountUp({ end, duration = 2000, startOnView = true, delay = 0 }: UseCountUpOptions) {
  const [value, setValue] = useState(0);
  const [started, setStarted] = useState(!startOnView);
  const ref = useRef<HTMLDivElement>(null);

  // Intersection observer to trigger on scroll into view
  useEffect(() => {
    if (!startOnView || !ref.current) return;
    // Without IntersectionObserver (older browsers, tests), count up straight away rather than crash.
    if (typeof IntersectionObserver === "undefined") {
      setStarted(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [startOnView]);

  // Animate the count
  useEffect(() => {
    if (!started) return;
    let frame = 0;
    let startTime = 0;

    function easeOutCubic(t: number) {
      return 1 - Math.pow(1 - t, 3);
    }

    function tick(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const easedProgress = easeOutCubic(progress);
      setValue(Math.round(easedProgress * end));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    }

    const timer = window.setTimeout(() => {
      startTime = performance.now();
      frame = requestAnimationFrame(tick);
    }, delay);

    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [started, end, duration, delay]);

  return { value, ref };
}
