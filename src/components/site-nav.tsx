"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CartIcon, ChatIcon } from "./icons";

/**
 * One item of the header's navigation: a pill on a wide screen, a row of the burger's sheet on a phone. Ticket 04 adds
 * the assistant. `count` is a badge, shown when it is above 0; a link with a badge gets `ariaLabel` as its accessible name.
 */
export type NavItem = { href: string; label: string; icon: "chat" | "cart"; count?: number; ariaLabel?: string };

function NavIcon({ icon }: { icon: NavItem["icon"] }) {
  return icon === "chat" ? <ChatIcon /> : <CartIcon />;
}

function Count({ count }: { count?: number }) {
  if (!count) return null;
  return (
    <span aria-hidden="true" className="rounded-full bg-accent px-1.5 text-xs font-semibold leading-5 text-white">
      {count}
    </span>
  );
}

/** Is the Customer on this item's page? The current page's item has the `soft` fill and `aria-current="page"`. */
function useCurrent(item: NavItem): boolean {
  return usePathname() === item.href;
}

/** The pill of a wide screen. */
export function NavPill({ item }: { item: NavItem }) {
  const current = useCurrent(item);
  return (
    <Link
      href={item.href}
      aria-label={item.count ? item.ariaLabel : undefined}
      aria-current={current ? "page" : undefined}
      className={`inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[15px] font-medium transition-colors duration-150 hover:bg-soft ${current ? "bg-soft" : ""}`}
    >
      <NavIcon icon={item.icon} />
      {item.label}
      <Count count={item.count} />
    </Link>
  );
}

/** The row of the burger's sheet. `onNavigate` closes the sheet. */
export function NavRow({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const current = useCurrent(item);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-label={item.count ? item.ariaLabel : undefined}
      aria-current={current ? "page" : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-xl px-4 text-base transition-colors duration-150 hover:bg-soft ${current ? "bg-soft" : ""}`}
    >
      <NavIcon icon={item.icon} />
      {item.label}
      <Count count={item.count} />
    </Link>
  );
}
