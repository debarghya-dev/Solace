import { cn } from "@/lib/utils";

export function SolaceLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0", className)}
    >
      <rect width="32" height="32" rx="10" fill="#3B6E5C" />
      <circle cx="16" cy="14" r="5.5" fill="#E6EFEA" fillOpacity="0.92" />
      <path
        d="M6.5 21.2C9.5 18.8 12.6 17.8 16 17.8C19.4 17.8 22.5 18.8 25.5 21.2"
        stroke="#F7F5F0"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M10.5 24.5C12.3 23.4 14.1 22.9 16 22.9C17.9 22.9 19.7 23.4 21.5 24.5"
        stroke="#C5D9CE"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MoodGlyph({
  score,
  className,
}: {
  score: number;
  className?: string;
}) {
  const s = Math.max(1, Math.min(5, Math.round(score)));
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-6", className)}
    >
      <circle cx="14" cy="14" r="11" stroke="currentColor" strokeWidth="1.7" />
      {s === 1 && (
        <>
          <path d="M9.2 12.2L11.2 11.4M18.8 12.2L16.8 11.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M9.8 18.6C10.9 16.7 12.3 15.9 14 15.9C15.7 15.9 17.1 16.7 18.2 18.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {s === 2 && (
        <>
          <circle cx="10.4" cy="12" r="1.2" fill="currentColor" />
          <circle cx="17.6" cy="12" r="1.2" fill="currentColor" />
          <path d="M10.3 17.8C11.4 16.7 12.6 16.3 14 16.3C15.4 16.3 16.6 16.7 17.7 17.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {s === 3 && (
        <>
          <circle cx="10.4" cy="12" r="1.2" fill="currentColor" />
          <circle cx="17.6" cy="12" r="1.2" fill="currentColor" />
          <path d="M10.2 16.9H17.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {s === 4 && (
        <>
          <path d="M9 12.2C9.5 11.3 10.9 11.3 11.4 12.2M16.6 12.2C17.1 11.3 18.5 11.3 19 12.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M10.2 16.2C11.3 17.6 12.6 18.2 14 18.2C15.4 18.2 16.7 17.6 17.8 16.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {s === 5 && (
        <>
          <circle cx="10.4" cy="11.6" r="1.25" fill="currentColor" />
          <circle cx="17.6" cy="11.6" r="1.25" fill="currentColor" />
          <path d="M9.4 15.5C10.5 18 12.1 19.2 14 19.2C15.9 19.2 17.5 18 18.6 15.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
