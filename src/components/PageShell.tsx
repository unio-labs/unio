import type { ReactNode } from "react";
import Backdrop from "./Backdrop";
import SiteFooter from "./SiteFooter";
import SiteNav from "./SiteNav";

/**
 * Frame for inner pages: the background, nav and footer around a
 * scrollable page.
 */
export default function PageShell({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label: string;
  className?: string;
}) {
  return (
    <div className="screen" id="page-scroll" aria-label={label}>
      <Backdrop still />
      <SiteNav />
      <main className={`content page${className ? ` ${className}` : ""}`}>{children}</main>
      <SiteFooter />
    </div>
  );
}
