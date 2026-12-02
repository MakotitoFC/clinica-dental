/** Ícono de diente (lucide no incluye uno). Mismo trazo y tamaño que los íconos de lucide. */
export function IconoDiente({ size = 18, strokeWidth = 2, className }: { size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7.5 3C5 3 3.5 4.9 3.5 7.4c0 2 .8 3.4 1.3 5.1.6 2 .7 3.6 1.1 5.2.4 1.8 1 3.3 2.2 3.3 1.3 0 1.4-2.5 2-4.2.4-1.2.8-1.8 1.9-1.8s1.5.6 1.9 1.8c.6 1.7.7 4.2 2 4.2 1.2 0 1.8-1.5 2.2-3.3.4-1.6.5-3.2 1.1-5.2.5-1.7 1.3-3.1 1.3-5.1C20.5 4.9 19 3 16.5 3c-1.7 0-2.8 1-4.5 1S9.2 3 7.5 3Z" />
    </svg>
  );
}
