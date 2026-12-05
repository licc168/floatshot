import { useId } from "react";

interface BrandLogoProps {
  size?: number;
}

/** FloatShot（浮影）统一品牌矢量标志，使用实例唯一渐变 ID 避免同屏冲突。 */
export function BrandLogo({ size = 30 }: BrandLogoProps) {
  const rawId = useId();
  const uid = rawId.replace(/:/g, "");
  const bgId = `fs-bg-${uid}`;
  const glowId = `fs-glow-${uid}`;
  const bracketId = `fs-bracket-${uid}`;
  const cardId = `fs-card-${uid}`;

  return (
    <svg width={size} height={size} viewBox="56 56 912 912" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="120" y1="84" x2="904" y2="940" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0B132B" />
          <stop offset="52%" stopColor="#172554" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <radialGradient
          id={glowId}
          cx="0"
          cy="0"
          r="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="translate(808 820) rotate(-135) scale(640)"
        >
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.46" />
          <stop offset="55%" stopColor="#2563EB" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#0B132B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={bracketId} x1="208" y1="228" x2="628" y2="640" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={cardId} x1="360" y1="356" x2="828" y2="756" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DBEAFE" />
        </linearGradient>
      </defs>

      <rect x="72" y="72" width="880" height="880" rx="206" fill={`url(#${bgId})`} />
      <rect x="72" y="72" width="880" height="880" rx="206" fill={`url(#${glowId})`} />
      <rect x="77" y="77" width="870" height="870" rx="201" stroke="#60A5FA" strokeOpacity="0.42" strokeWidth="10" />

      <rect x="208" y="228" width="420" height="412" rx="76" fill="#38BDF8" fillOpacity="0.14" />
      <path d="M 208 360 V 284 C 208 253 233 228 264 228 H 348" stroke={`url(#${bracketId})`} strokeWidth="52" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 208 508 V 584 C 208 615 233 640 264 640 H 332" stroke={`url(#${bracketId})`} strokeWidth="52" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 496 228 H 572 C 603 228 628 253 628 284 V 330" stroke={`url(#${bracketId})`} strokeWidth="52" strokeLinecap="round" strokeLinejoin="round" />

      <rect x="316" y="386" width="504" height="404" rx="94" fill="#020617" fillOpacity="0.52" />

      <rect x="372" y="266" width="400" height="68" rx="34" fill="#EFF6FF" fillOpacity="0.96" />
      <circle cx="424" cy="300" r="19" fill="#10B981" />
      <rect x="466" y="290" width="168" height="20" rx="10" fill="#2563EB" fillOpacity="0.45" />

      <rect x="340" y="356" width="488" height="400" rx="92" fill={`url(#${cardId})`} />
      <circle cx="436" cy="662" r="24" fill="#0EA5E9" />
      <path d="M 512 626 L 664 474 M 540 474 H 664 V 598" stroke="#1D4ED8" strokeWidth="58" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
