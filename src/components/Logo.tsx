/** Chat bubble with an open padlock: back in chat. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden>
      <path
        d="M10 3h20a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7H19l-7.3 6.1A1 1 0 0 1 10 36.3V31a7 7 0 0 1-7-7V10a7 7 0 0 1 7-7Z"
        className="fill-violet-500"
      />
      <path
        d="M15.5 16v-3.5a4.5 4.5 0 0 1 8.7-1.6"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <rect x="12.5" y="15.5" width="15" height="11" rx="2.5" fill="white" />
      <circle cx="20" cy="21" r="1.75" className="fill-violet-500" />
    </svg>
  )
}
