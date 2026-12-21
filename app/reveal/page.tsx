"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import Snow from "@/components/Snow";
import Confetti from "@/components/Confetti";
import { JinglePlayer } from "@/lib/jingle";
import "./reveal.css";

const NightScene = dynamic(() => import("@/components/scene/NightScene"), { ssr: false });

type Phase = "form" | "loading" | "opening" | "revealed";
type Result = { you: string; friend: { name: string; department: string } };

const Icon = {
  gift: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-4-6-4-5-1 .5 1.5 3 1 5 1zm0 0c1.5-4 6-4 5-1-.5 1.5-3 1-5 1z" />
    </svg>
  ),
  on: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />
    </svg>
  ),
  off: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9l5 6M22 9l-5 6" />
    </svg>
  ),
  replay: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8" /><path d="M3 3v5h5M10 9l5 3-5 3z" />
    </svg>
  ),
};

function GiftBox({ phase }: { phase: Phase }) {
  const ribbonV = "linear-gradient(90deg, transparent 42%, var(--rib) 42%, var(--rib) 58%, transparent 58%)";
  return (
    <div className={`gift3d ${phase}`} aria-hidden>
      <div className="beam" />
      <div className="halo" />
      <div className="cube">
        {/* base */}
        <div className="face base f-front" style={{ backgroundImage: ribbonV }} />
        <div className="face base f-back" style={{ backgroundImage: ribbonV }} />
        <div className="face base f-right" style={{ backgroundImage: ribbonV }} />
        <div className="face base f-left" style={{ backgroundImage: ribbonV }} />
        <div className="face inside" />
        {/* lid */}
        <div className="lid">
          <div className="face lidf f-front" style={{ backgroundImage: ribbonV }} />
          <div className="face lidf f-back" style={{ backgroundImage: ribbonV }} />
          <div className="face lidf f-right" style={{ backgroundImage: ribbonV }} />
          <div className="face lidf f-left" style={{ backgroundImage: ribbonV }} />
          <div className="face lidtop" />
          <div className="bow">
            <i className="loop l1" /><i className="loop l2" /><i className="knot" />
          </div>
        </div>
      </div>
      <div className="shadow" />
    </div>
  );
}

export default function RevealPage() {
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const [sceneFailed, setSceneFailed] = useState(false);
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

  const inForm = phase === "form" || phase === "loading";

  return (
    <main className="reveal-bg">
      <NightScene phase={phase} onFail={() => setSceneFailed(true)} />
      {sceneFailed && <Snow count={70} />}
      <div className="vignette" aria-hidden />

      <section className={`card reveal-card ${inForm ? "is-form" : "is-result"}`} key={inForm ? "form" : "result"}>
        {inForm ? (
          <>
            <span className="logo-pill"><img src="/logo.avif" alt="Go Kite Tours" className="brand-logo" /></span>
            <p className="eyebrow"><span />Secret Santa<span /></p>
            <h1>Who&rsquo;s your<br /><em>Christmas friend?</em></h1>
            <p className="lede">Enter your personal email and we&rsquo;ll unwrap your gift.</p>
            <form onSubmit={submit} className="stack">
              <input
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                aria-label="Personal email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={phase === "loading"}
              />
              <button className="btn btn-gold btn-lg" disabled={phase === "loading"}>
                {phase === "loading" ? <><span className="spinner" />Checking Santa&rsquo;s list&hellip;</> : <>{Icon.gift}Reveal my friend</>}
              </button>
            </form>
            {error && <p className="error" role="alert">{error}</p>}
          </>
        ) : (
          <>
            <button className="mute" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
              {muted ? Icon.off : Icon.on}
            </button>
            <p className="eyebrow"><span />Ho ho ho, {result?.you}<span /></p>
            <GiftBox phase={phase} />
            {phase === "revealed" && result && (
              <>
                <Confetti />
                <div className="friend pop">
                  <p className="lede">Your Christmas friend is</p>
                  <h2 className="friend-name">{result.friend.name}</h2>
                  <span className="dept-pill">{result.friend.department}</span>
                </div>
                <p className="secret">Shhh &mdash; keep it a secret. Merry Christmas!</p>
                <button className="btn btn-glass" onClick={replay}>{Icon.replay}Play song again</button>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
