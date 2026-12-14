/** The mark of Bakery8 (variant A of the mockup): a stem with a "3" to its right, so it reads as a B and hints at an 8. It takes the colour of its text. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth={7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M18 9v46" />
      <path d="M27 10h9a11 11 0 0 1 0 22h-4m0 0h5a12 12 0 0 1 0 24h-10" />
    </svg>
  );
}
