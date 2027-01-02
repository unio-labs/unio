import Link from "next/link";
import { Fragment } from "react";
import Backdrop from "./Backdrop";
import SiteFooter from "./SiteFooter";
import SiteNav from "./SiteNav";
import TokenAddress from "./TokenAddress";
import FeatureCards from "./home/FeatureCards";
import KeyStage from "./home/KeyStage";

const HEADLINE = ["One API key.", "Up to 10 models."].map((sentence) => sentence.split(" "));
const WORDS_BEFORE = [0, HEADLINE[0].length];

/** The landing page, from unio-app/index.html: headline and animated key, then what Unio does. */
export default function Landing() {
  return (
    <div className="screen" id="page-scroll">
      <Backdrop />
      <SiteNav landing />
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__head">
            <h1 className="hero__title" id="hero-title">
              {HEADLINE.map((words, s) => (
                <Fragment key={s}>
                  {s > 0 && " "}
                  <span>
                    {words.map((word, i) => (
                      <Fragment key={word}>
                        {i > 0 && " "}
                        <span className="hero__word" style={{ animationDelay: `${((WORDS_BEFORE[s] + i) * 0.08).toFixed(2)}s` }}>
                          {word}
                        </span>
                      </Fragment>
                    ))}
                  </span>
                </Fragment>
              ))}
            </h1>
            <p className="hero__text">Use different AI models through one unified API key.</p>
            <Link className="btn-primary hero__cta" href="/router">
              Get your key
            </Link>
          </div>
          <KeyStage />
        </section>
        <div className="content hm" id="main">
          <FeatureCards />
          <TokenAddress variant="strip" />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
