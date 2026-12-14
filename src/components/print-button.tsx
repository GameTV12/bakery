"use client";

/** Opens the browser's print dialog. Hidden on paper. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-xl bg-accent px-4 py-2 font-semibold text-white transition-colors duration-150 hover:bg-accent-hover print:hidden"
    >
      {label}
    </button>
  );
}
