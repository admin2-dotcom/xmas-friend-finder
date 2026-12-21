"use client";
import { useEffect, useRef, useState } from "react";
import Snow from "@/components/Snow";
import SantaSleigh from "@/components/SantaSleigh";
import Confetti from "@/components/Confetti";
import { JinglePlayer } from "@/lib/jingle";

type Phase = "form" | "loading" | "opening" | "revealed";
type Result = { you: string; friend: { name: string; department: string } };

export default function RevealPage() {
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const player = useRef<JinglePlayer | null>(null);

  useEffect(() => () => player.current?.stop(), []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!player.current) player.current = new JinglePlayer();
    player.current.unlock(); // must happen during the click for mobile browsers
    setPhase("loading");
    try {
      const res = await fetch("/api/reveal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong");
        setPhase("form");
        return;
      }
      setResult(data);
      setPhase("opening");
      setTimeout(() => {
        setPhase("revealed");
        player.current?.play(2);
      }, 1800);
    } catch {
      setError("Network problem. Please try again.");
      setPhase("form");
    }
  }

  function toggleMute() {
    const m = !muted;
    setMuted(m);
    player.current?.setMuted(m);
  }

  function replay() {
    player.current?.unlock();
    player.current?.play(1);
  }

  return (
    <main className="reveal-bg">
      <SantaSleigh />
      <Snow count={70} />
      <div className="lights" aria-hidden>
        {Array.from({ length: 14 }).map((_, i) => <span key={i} style={{ animationDelay: `${i * 0.15}s` }} />)}
      </div>

      <section className="card reveal-card">
        {phase === "form" || phase === "loading" ? (
          <>
            <img src="/logo.avif" alt="Go Kite Tours" className="brand-logo" />
            <div className="big-emoji">🎅</div>
            <h1>Xmas Friend Finder</h1>
            <p className="muted">Enter your personal email to find out who your Christmas friend is!</p>
            <form onSubmit={submit} className="stack">
              <input
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={phase === "loading"}
              />
              <button className="btn btn-red btn-lg" disabled={phase === "loading"}>
                {phase === "loading" ? "Checking Santa's list…" : "🎁 Reveal my friend"}
              </button>
            </form>
            {error && <p className="error">{error}</p>}
          </>
        ) : (
          <>
            <button className="mute" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
              {muted ? "🔇" : "🔔"}
            </button>
            <p className="hello">Ho ho ho, {result?.you}! 🎄</p>
            <div className={`gift ${phase}`}>
              <div className="lid"><div className="bow" /></div>
              <div className="box" />
            </div>
            {phase === "revealed" && result && (
              <>
                <Confetti />
                <div className="friend pop">
                  <p className="muted">Your Christmas friend is</p>
                  <h2>{result.friend.name}</h2>
                  <p className="dept">{result.friend.department}</p>
                </div>
                <p className="muted small">🤫 Keep it a secret! Merry Christmas!</p>
                <button className="btn btn-ghost" onClick={replay}>🎶 Play song again</button>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
