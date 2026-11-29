"use client";

/** Opens the browser's print dialog. Hidden on paper. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded bg-amber-800 px-4 py-2 font-semibold text-white hover:bg-amber-900 print:hidden"
    >
      {label}
    </button>
  );
}
