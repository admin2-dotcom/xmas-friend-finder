"use client";
import { useEffect, useState } from "react";

type Flake = { left: number; size: number; dur: number; delay: number; drift: number };

export default function Snow({ count = 45 }: { count?: number }) {
  const [flakes, setFlakes] = useState<Flake[]>([]);
  useEffect(() => {
    setFlakes(
      Array.from({ length: count }, () => ({
        left: Math.random() * 100,
        size: 8 + Math.random() * 16,
        dur: 7 + Math.random() * 10,
        delay: -Math.random() * 15,
        drift: (Math.random() - 0.5) * 80,
      }))
    );
  }, [count]);
  return (
    <div className="snow" aria-hidden>
      {flakes.map((f, i) => (
        <span
          key={i}
          style={{
            left: `${f.left}%`,
            fontSize: f.size,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
