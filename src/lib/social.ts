/** Unio's official accounts. Every social link on the site comes from here. */
export interface SocialConfig {
  x: string;
  xHandle: string;
  /** Full https:// address. While it is unset, nothing is shown for it. */
  telegram?: string;
}

export const SOCIAL: SocialConfig = {
  x: "https://x.com/unio_ia",
  xHandle: "@unio_ia",
};

export interface SocialLink {
  id: "x" | "telegram";
  /** The network's name, for screen readers. */
  network: string;
  label: string;
  url: string;
}

/** The links that are set, in the order they are shown. */
export function socialLinks({ x, xHandle, telegram }: SocialConfig = SOCIAL): SocialLink[] {
  const links: SocialLink[] = [{ id: "x", network: "X", label: xHandle, url: x }];
  if (telegram) links.push({ id: "telegram", network: "Telegram", label: "Telegram", url: telegram });
  return links;
}
