"use client";
import { useMemo } from "react";

const COLORS = ["#e63946", "#2a9d8f", "#f4d35e", "#ffffff", "#43aa8b", "#ff8fa3"];

export default function Confetti({ pieces = 90 }: { pieces?: number }) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        x: (Math.random() - 0.5) * 900,
        y: -200 - Math.random() * 400,
        r: Math.random() * 720,
        c: COLORS[i % COLORS.length],
        d: 1.4 + Math.random() * 1.4,
        w: 6 + Math.random() * 8,
      })),
    [pieces]
  );
  return (
    <div className="confetti" aria-hidden>
      {items.map((p, i) => (
        <i
          key={i}
          style={{
            background: p.c,
            width: p.w,
            height: p.w * 0.45,
            animationDuration: `${p.d}s`,
            ["--x" as string]: `${p.x}px`,
            ["--y" as string]: `${p.y}px`,
            ["--r" as string]: `${p.r}deg`,
          }}
        />
      ))}
    </div>
  );
}
