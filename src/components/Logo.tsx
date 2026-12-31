/** The Unio mark (unio-app/unio-logo.svg without its square) and name. */
export default function Logo({ size = 30 }: { size?: number }) {
  return (
    <>
      <svg aria-hidden="true" width={size} height={size} viewBox="212 243 376 376">
        <path d="M270 250V440A130 130 0 0 0 530 440V250" fill="none" stroke="#F4F5F7" strokeWidth="96" />
        <circle cx="400" cy="292" r="48" fill="#C8952B" />
      </svg>
      Unio
    </>
  );
}
