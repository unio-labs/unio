"use client";

import { useEffect, useRef } from "react";
import { MODEL_CARDS } from "@/lib/model-cards";

const INTRO = 2.4;
const LOOP = 12;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const back = (p: number) => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2);
const bounce = (p: number) => {
  const n = 7.5625;
  const d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
};

/**
 * The key with ten model cards around it, from unio-app/index.html: the cards
 * fly in, hop, line up, dive into the key and burst out again joined by beams.
 *
 * Added to the original: a tighter ring on phones so the cards stay readable,
 * and no work while it is off screen or the visitor prefers reduced motion.
 */
export default function KeyStage() {
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current!;
    const world = el.querySelector<HTMLElement>("[data-world]")!;
    const key = el.querySelector<HTMLElement>("[data-key]")!;
    const wave = el.querySelector<HTMLElement>("[data-wave]")!;
    const cards = [...el.querySelectorAll<HTMLElement>("[data-card]")];
    const beams = [...el.querySelectorAll<HTMLElement>("[data-beam]")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    let narrow = 1;
    const resize = () => {
      const phone = el.clientWidth < 700;
      narrow = phone ? 0.75 : 1;
      world.style.transform = `scale(${Math.min(0.88, el.clientWidth / (phone ? 860 : 1180))})`;
    };

    const draw = (t: number) => {
      const spots: [number, number][] = [];
      const u = t < INTRO ? -1 : (t - INTRO) % LOOP;
      const spin = t * 0.55 + (u > 10 ? ease((u - 10) / 2) * Math.PI * 2 : 0);
      const line = u < 0 ? 0 : ease(clamp((u - 4) / 0.9));
      const dive = u < 0 ? 0 : ease(clamp((u - 7.5) / 0.8));
      const out = u < 8.8 ? 0 : clamp((u - 8.8) / 1.1);
      let thump = 0;

      cards.forEach((c, i) => {
        const a = (i * Math.PI) / 5 + spin;
        const ox = Math.sin(a) * 440;
        const oz = Math.cos(a) * 440;
        const oy = oz * 0.2;
        let x = ox, y = oy, z = oz, size = 1, rot = 0, flip = 0, sx = 1, sy = 1, op = 1;
        if (u < 0) {
          // fly in
          const p = clamp((t - 0.7 - i * 0.08) / 0.9);
          const e = back(p);
          x = mix(ox * 3.2, ox, e);
          y = mix(-500, oy, e);
          rot = (1 - p) * (i % 2 ? 200 : -200);
          op = clamp(p * 3);
        } else if (u < 4) {
          // hop, one after another
          const p = (u - 0.3 - i * 0.31) / 0.85;
          if (p > 0 && p < 1) {
            const h = Math.sin(p * Math.PI);
            y -= h * 190;
            flip = p * Math.PI * 2;
            rot = Math.sin(p * Math.PI * 2) * 12;
            size = 1 + h * 0.12;
            sx = 1 - h * 0.08;
            sy = 1 + h * 0.1;
          } else if (p >= 1 && p < 1.3) {
            const s = Math.sin(((p - 1) / 0.3) * Math.PI);
            sx = 1 + s * 0.14;
            sy = 1 - s * 0.14;
            y += s * 18;
            thump = Math.max(thump, s);
          }
        } else {
          // line up in two rows, then dive into the key
          const col = (i % 5) - 2;
          const row = Math.floor(i / 5);
          const hop = u > 4.9 && u < 7.5 ? Math.pow(Math.max(0, Math.sin((u - 4.9) * 4.8 - (i % 5) * 0.65 - row * 0.9)), 2) : 0;
          x = mix(ox, col * 180, line);
          y = mix(oy, 30 + row * 185 - hop * 30, line);
          z = mix(oz, 0, line);
          rot = line * (col * 2 + hop * (i % 2 ? 6 : -6));
          size = mix(1, 0.86, line) + hop * 0.04;
          x = mix(x, 0, dive);
          y = mix(y, -10, dive);
          rot += dive * 360;
          size = mix(size, 0.08, dive);
          op = 1 - clamp((dive - 0.75) * 4);
          if (u >= 8.8) {
            // burst back out
            const e = back(out);
            x = ox * e;
            y = oy * e;
            z = oz * e;
            size = mix(0.08, 1, e);
            rot = 0;
            op = clamp(out * 5);
          }
        }
        x *= narrow;
        const k = 1500 / (1500 - z);
        const f = Math.abs(Math.cos(flip));
        spots[i] = [x * k, y * k];
        c.style.transform = `translate(${x * k}px,${y * k}px) rotate(${rot}deg) scale(${k * size * sx * Math.max(0.06, f)},${k * size * sy})`;
        c.style.zIndex = String(Math.round(z) + 500 + (flip ? 80 : 0));
        c.style.opacity = String(op);
      });

      const drop = bounce(clamp(t / 1.1));
      const charge = u > 7.9 && u < 8.8 ? clamp((u - 7.9) / 0.9) : 0;
      const pop = u >= 8.8 && u < 9.6 ? Math.sin(((u - 8.8) / 0.8) * Math.PI) : 0;
      const ks = 1 + charge * 0.25 + pop * 0.22 + thump * 0.08;
      const ky = mix(-620, 0, drop) + (t < INTRO ? 0 : Math.sin(t * 2.4) * 14) - line * (1 - dive) * 180;
      const turn = u > 5 && u < 7.5 ? Math.cos(((u - 5) / 2.5) * Math.PI * 4) : 1;
      key.style.transform = `translate(0px,${ky}px) rotate(${Math.sin(t * 1.7) * 7}deg) scale(${ks * turn},${ks})`;

      const w = u >= 8.8 && u < 10 ? (u - 8.8) / 1.2 : t > 1.05 && t < 2.05 ? t - 1.05 : -1;
      wave.style.opacity = String(w < 0 ? 0 : 1 - w);
      wave.style.transform = `scale(${w < 0 ? 1 : 0.4 + w * 6})`;

      const glow = u >= 8.8 && u < 11.4 ? clamp((u - 8.8) / 0.25) * clamp((11.4 - u) / 0.8) : 0;
      const top = ky - 60;
      beams.forEach((b, i) => {
        b.style.opacity = String(glow);
        if (!glow) return;
        const [dx, dy] = [spots[i][0], spots[i][1] - top];
        b.style.width = `${Math.hypot(dx, dy)}px`;
        b.style.transform = `translate(0px,${top}px) rotate(${Math.atan2(dy, dx)}rad)`;
        (b.firstElementChild as HTMLElement).style.left = `${(((u - 8.8) * 0.9 + i * 0.07) % 1) * 100}%`;
      });
    };

    let time = 0;
    let last = 0;
    let raf = 0;
    let visible = true;
    const frame = (now: number) => {
      time += Math.max(0, Math.min((now - last) / 1000, 0.05));
      last = now;
      draw(time);
      raf = requestAnimationFrame(frame);
    };
    const update = () => {
      cancelAnimationFrame(raf);
      if (reduced.matches) return draw(INTRO);
      if (!visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onResize = new ResizeObserver(() => {
      resize();
      if (reduced.matches) draw(INTRO);
    });
    const onScreen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    resize();
    draw(reduced.matches ? INTRO : 0);
    world.classList.add("is-ready");
    update();
    onResize.observe(el);
    onScreen.observe(el);
    reduced.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(raf);
      onResize.disconnect();
      onScreen.disconnect();
      reduced.removeEventListener("change", update);
    };
  }, []);

  return (
    <div className="stage" ref={stage} aria-hidden="true">
      <div className="stage__world" data-world>
        <div className="stage__shadow" />
        <div className="stage__wave" data-wave />
        <div className="stage__beams">
          {MODEL_CARDS.map(({ name }) => (
            <div key={name} className="stage__beam" data-beam>
              <i />
            </div>
          ))}
        </div>
        {MODEL_CARDS.map(({ name, background, color }) => (
          <div key={name} className="stage__card" data-card style={{ background, color }}>
            {name}
            <span>Connected</span>
          </div>
        ))}
        <div className="stage__key" data-key>
          <svg viewBox="0 0 120 240">
            <circle cx="60" cy="56" r="38" fill="none" stroke="#C8952B" strokeWidth="20" />
            <path d="M50 98H70V224L60 236L50 224Z" fill="#C8952B" />
            <path d="M70 160H100V180H70ZM70 196H92V216H70Z" fill="#A87A1C" />
            <path d="M36 40A30 30 0 0 1 60 26" stroke="#FFE7A8" strokeWidth="7" fill="none" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
