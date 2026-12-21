// Decorative night sky: twinkling stars, moon, Santa's sleigh flying across, snowy hills.
export default function SantaSleigh() {
  return (
    <div className="sky" aria-hidden>
      <div className="stars" />
      <div className="moon" />
      <div className="sleigh">
        <span className="deer">🦌🦌🦌</span>
        <span className="rig">🛷</span>
        <span className="santa">🎅</span>
        <span className="gifts">🎁</span>
      </div>
      <div className="hills">
        <span className="hill h1" />
        <span className="hill h2" />
        <span className="tree t1">🎄</span>
        <span className="tree t2">🎄</span>
        <span className="tree t3">⛄</span>
      </div>
    </div>
  );
}
