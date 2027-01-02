import CopyButton from "@/components/integrations/CopyButton";
import { SOCIAL } from "@/lib/social";

const { tokenTicker, tokenContractAddress, tokenChain, tokenExplorerUrl } = SOCIAL;
const SHORT_ADDRESS = `${tokenContractAddress.slice(0, 6)}…${tokenContractAddress.slice(-4)}`;
const COPY_LABEL = `${tokenTicker} address ${tokenContractAddress}`;

/** The official token address: a "strip" for the homepage, or a "compact" row for the footer. */
export default function TokenAddress({ variant }: { variant: "strip" | "compact" }) {
  if (variant === "compact") {
    return (
      <div className="token-compact">
        <span className="token-compact__label">CA</span>
        <a
          className="token-compact__link"
          href={tokenExplorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={tokenContractAddress}
          aria-label={`${tokenTicker} ${SHORT_ADDRESS} on the ${tokenChain} explorer`}
        >
          {SHORT_ADDRESS}
        </a>
        <CopyButton text={tokenContractAddress} label={COPY_LABEL} className="token-copy" />
      </div>
    );
  }
  return (
    <section className="token-strip" aria-label={`${tokenTicker} token`}>
      <span className="token-strip__name">
        <strong>{tokenTicker}</strong> · {tokenChain}
      </span>
      <span className="token-strip__address" title={tokenContractAddress}>
        {SHORT_ADDRESS}
      </span>
      <CopyButton text={tokenContractAddress} label={COPY_LABEL} className="token-copy" />
      <a
        className="token-strip__link"
        href={tokenExplorerUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Explorer: view ${tokenTicker} on Basescan`}
      >
        Explorer <span aria-hidden="true">↗</span>
      </a>
    </section>
  );
}
