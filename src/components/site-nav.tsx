import Link from "next/link";
import { CartIcon, ChatIcon } from "./icons";

/** One item of the header's navigation: a pill on a wide screen, a row of the burger's sheet on a phone. Tickets 02 and 04 add the cart and the assistant. */
export type NavItem = { href: string; label: string; icon: "chat" | "cart"; count?: number };

function NavIcon({ icon }: { icon: NavItem["icon"] }) {
  return icon === "chat" ? <ChatIcon /> : <CartIcon />;
}

function Count({ count }: { count?: number }) {
  if (!count) return null;
  return (
    <span className="rounded-full bg-accent px-1.5 text-xs font-semibold leading-5 text-white">{count}</span>
  );
}

/** The pill of a wide screen. */
export function NavPill({ item }: { item: NavItem }) {
  return (
    <Link
      href={item.href}
      className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-[15px] font-medium transition-colors duration-150 hover:bg-soft"
    >
      <NavIcon icon={item.icon} />
      {item.label}
      <Count count={item.count} />
    </Link>
  );
}

/** The row of the burger's sheet. `onNavigate` closes the sheet. */
export function NavRow({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="flex min-h-12 items-center gap-3 rounded-xl px-4 text-base transition-colors duration-150 hover:bg-soft"
    >
      <NavIcon icon={item.icon} />
      {item.label}
      <Count count={item.count} />
    </Link>
  );
}
