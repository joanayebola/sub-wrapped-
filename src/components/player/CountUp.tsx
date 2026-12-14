"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

/**
 * Counts the leading number in a formatted value ("269,128", "36%", "19 hours")
 * up from zero over 400ms. Reduced motion shows the final value immediately.
 * The accessible text is always the final value.
 */
export function CountUp({ value }: { value: string }) {
  const reduce = useReducedMotion();
  const match = /^(\D*)([\d,]+(?:\.\d+)?)(.*)$/.exec(value);
  const target = match ? Number(match[2].replace(/,/g, "")) : NaN;
  const decimals = match && match[2].includes(".") ? match[2].split(".")[1].length : 0;
  const animate = !reduce && Number.isFinite(target) && target >= 10;
  const [shown, setShown] = useState(animate ? 0 : target);

  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 400);
      setShown(target * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, target]);

  if (!match || !animate) return <>{value}</>;
  const num = shown.toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <>
      <span aria-hidden="true">{`${match[1]}${num}${match[3]}`}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}
