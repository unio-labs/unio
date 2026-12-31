"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LEADERBOARD_ENABLED } from "@/lib/features";
import Logo from "./Logo";
import PhaseTeaser from "./PhaseTeaser";
import WalletButton from "./wallet/WalletButton";

const LEADERBOARD = LEADERBOARD_ENABLED ? [{ href: "/leaderboard", label: "Leaderboard" }] : [];

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/router", label: "Router" },
  { href: "/integrations", label: "Integrations" },
  { href: "/docs", label: "Docs" },
  ...LEADERBOARD,
];

/** The landing page's own links. */
export const LANDING_LINKS = [
  { href: "/router", label: "Models" },
  { href: "/integrations", label: "Integrations" },
  { href: "/docs", label: "Docs" },
  { href: "/docs#payments", label: "Pricing" },
  ...LEADERBOARD,
];

/** `landing` has the landing page's links and scrolls away; elsewhere the nav stays on top of the page. */
export default function SiteNav({ landing = false }: { landing?: boolean }) {
  const pathname = usePathname();
  const id = useId();
  const [open, setOpen] = useState(false); // phones only: wide screens always show the links
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    // The Coming Soon dialog opens from the menu, which stays open under it
    const inDialog = (target: EventTarget | null) => target instanceof Element && !!target.closest("dialog");
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node) && !inDialog(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || inDialog(e.target)) return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <header ref={root} className={`nav ${landing ? "nav--landing" : "nav--solid"}`}>
      <Link className="logo" href="/">
        <Logo />
      </Link>
      <button
        ref={toggle}
        type="button"
        className="nav__toggle"
        aria-expanded={open}
        aria-controls={`${id}-links`}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d={open ? "M6 6l12 12M18 6L6 18" : "M4 8h16M4 16h16"} />
        </svg>
      </button>
      <nav className={`nav__links${open ? " is-open" : ""}`} id={`${id}-links`} aria-label="Primary">
        {(landing ? LANDING_LINKS : NAV_LINKS).map(({ href, label }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}>
              {label}
            </Link>
          );
        })}
        <PhaseTeaser />
      </nav>
      <div className="nav__wallet">
        <WalletButton />
      </div>
    </header>
  );
}
