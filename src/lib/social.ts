/** Unio's official accounts. Every social link on the site comes from here. */
export interface SocialConfig {
  x: string;
  xHandle: string;
  github: string;
  githubLabel: string;
  /** Full https:// address. While it is unset, nothing is shown for it. */
  telegram?: string;
}

export const SOCIAL: SocialConfig = {
  x: "https://x.com/unio_ia",
  xHandle: "@unio_ia",
  github: "https://github.com/unio-labs/unio",
  githubLabel: "unio-labs/unio",
};

export interface SocialLink {
  id: "x" | "github" | "telegram";
  /** The network's name, for screen readers. */
  network: string;
  label: string;
  /** What screen readers say, when it isn't "label on network". */
  ariaLabel?: string;
  url: string;
}

/** The links that are set, in the order they are shown. */
export function socialLinks({ x, xHandle, github, githubLabel, telegram }: SocialConfig = SOCIAL): SocialLink[] {
  const links: SocialLink[] = [
    { id: "x", network: "X", label: xHandle, url: x },
    { id: "github", network: "GitHub", label: githubLabel, ariaLabel: "Unio on GitHub", url: github },
  ];
  if (telegram) links.push({ id: "telegram", network: "Telegram", label: "Telegram", url: telegram });
  return links;
}
