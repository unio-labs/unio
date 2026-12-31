import Logo from "./Logo";
import SocialLinks from "./SocialLinks";

/** The logo and official accounts, at the bottom of every page. */
export default function SiteFooter() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="logo footer__brand">
          <Logo size={26} />
        </div>
        <SocialLinks />
      </div>
    </footer>
  );
}
