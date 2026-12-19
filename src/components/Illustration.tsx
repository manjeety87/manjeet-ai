import { ILLUSTRATIONS, STAND_INS, type IllustrationName } from "@/lib/illustrations";

type Props = {
  name: IllustrationName;
  /** What the picture shows, for screen readers. Empty string if decorative. */
  alt: string;
  className?: string;
};

export function Illustration({ name, alt, className = "" }: Props) {
  const src = ILLUSTRATIONS[name];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={`slot-img ${className}`} draggable={false} />;
  }
  return (
    <div className={`slot ${className}`} role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
      {STAND_INS[name].map((word) => (
        <span key={word}>{word}</span>
      ))}
    </div>
  );
}
