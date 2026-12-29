interface IconProps {
  className?: string;
}

/** The brand: a fish with a wasabi leaf for a tail. */
export function FishMark({ className }: IconProps) {
  return (
    <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
      <path
        fill="currentColor"
        d="M3 20C9 8 23 3 34 8c6 3 9 7 11 12-2 5-5 9-11 12C23 37 9 32 3 20Z"
      />
      <path
        fill="var(--leaf, currentColor)"
        d="M43 20C47 7 58 3 61 11c1 4-1 7-4 9 3 2 5 5 4 9-3 8-14 4-18-9Z"
      />
      <circle cx="14" cy="17" r="2.4" fill="var(--eye, var(--wasabi))" />
      <path
        d="M23 12c3 5 3 11 0 16"
        fill="none"
        stroke="var(--eye, var(--wasabi))"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CoinIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="var(--nori)" />
      <circle cx="12" cy="12" r="8.5" fill="#d3e97f" />
      <path
        fill="var(--nori)"
        d="M12 18C6 14 5.5 8 9 7.5c1.5 0 2.5 1 3 2 .5-1 1.5-2 3-2 3.5.5 3 6.5-3 10.5Z"
      />
    </svg>
  );
}

export function StarIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="var(--salmon)"
        stroke="var(--nori)"
        strokeWidth="2"
        strokeLinejoin="round"
        d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8Z"
      />
    </svg>
  );
}

export function BackIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M15 4 7 12l8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Bobber({ className }: IconProps) {
  return (
    <svg viewBox="0 0 40 64" className={className} aria-hidden="true">
      <path d="M20 2v14M20 50v12" stroke="var(--nori)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="20" cy="33" r="17" fill="var(--rice)" />
      <path d="M3 33a17 17 0 0 1 34 0Z" fill="var(--salmon)" />
      <circle cx="20" cy="33" r="17" fill="none" stroke="var(--nori)" strokeWidth="3" />
    </svg>
  );
}

export function SoundIcon({ className, isMuted }: IconProps & { isMuted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" className={className} aria-hidden="true">
      <path fill="currentColor" d="M3 9h4l6-5v16l-6-5H3Z" />
      <path
        d={isMuted ? "M16 9l5 6M21 9l-5 6" : "M16 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
