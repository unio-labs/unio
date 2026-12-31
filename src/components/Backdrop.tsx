import { MODEL_CARDS } from "@/lib/model-cards";

/** Height and tilt of each faded card; they alternate left and right. */
const SIDES = [
  { top: "20%", rotate: "-12deg" },
  { top: "16%", rotate: "10deg" },
  { top: "50%", rotate: "8deg" },
  { top: "46%", rotate: "-9deg" },
  { top: "80%", rotate: "14deg" },
  { top: "76%", rotate: "-14deg" },
];

/** The spotlight and grid floor behind every page. `still` is for inner pages: no motion, and faded model cards at the sides. */
export default function Backdrop({ still = false }: { still?: boolean }) {
  return (
    <div className={`backdrop${still ? " backdrop--still" : ""}`} aria-hidden="true">
      <div className="backdrop__spot" />
      <div className="backdrop__floor">
        <div className="backdrop__plane" />
      </div>
      <div className="backdrop__vignette" />
      {still && (
        <div className="backdrop__cards">
          {SIDES.map((side, i) => {
            const { name, background, color } = MODEL_CARDS[i];
            return (
              <div key={name} className="backdrop__side" style={side}>
                <div className="backdrop__card" style={{ background, color, animationDelay: `${i * -1.3}s` }}>
                  {name}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
