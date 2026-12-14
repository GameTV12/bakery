import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Logo } from "./logo";
import { signOut } from "@/staff/actions";
import { mayOpen, type StaffRole } from "@/staff/roles";
import { counterPath, deskPath, eveningPath, overviewPath, packingPath, phoneEntryPath, planPath, settingsPath } from "@/staff/paths";

type Section = "desk" | "phone" | "counter" | "packing" | "plan" | "evening" | "overview" | "settings";

/**
 * The header of every Staff page: where to go (the desk, phone entry, the pickup counter, the packing list, the Bake
 * Plan, the evening form, the overview, the settings) and the sign-out button. `current` marks the section the page belongs to; the links are the ones that `role` may open (a baker sees only the Bake Plan).
 */
export async function StaffHeader({ name, role, current }: { name: string; role: StaffRole; current: Section }) {
  const t = await getTranslations("StaffHeader");
  const links: { section: Section; href: string; label: string }[] = [
    { section: "desk", href: deskPath(), label: t("desk") },
    { section: "phone", href: phoneEntryPath(), label: t("phone") },
    { section: "counter", href: counterPath(), label: t("counter") },
    { section: "packing", href: packingPath(), label: t("packing") },
    { section: "plan", href: planPath(), label: t("plan") },
    { section: "evening", href: eveningPath(), label: t("evening") },
    { section: "overview", href: overviewPath(), label: t("overview") },
    { section: "settings", href: settingsPath(), label: t("settings") },
  ];

  return (
    <header className="border-b border-line bg-cream">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 md:px-7">
        <span className="flex items-center gap-2.5">
          <Logo className="size-8 shrink-0 text-accent md:size-10" />
          <span className="font-serif text-[22px] font-semibold leading-tight">Bakery8</span>
        </span>
        <form action={signOut} className="flex items-center gap-3">
          <span className="text-ink">{t("signedIn", { name })}</span>
          <button
            type="submit"
            className="min-h-10 rounded-xl border border-line px-4 font-medium transition-colors duration-150 hover:bg-soft"
          >
            {t("signOut")}
          </button>
        </form>
      </div>
      <nav aria-label={t("menu")} className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 pb-2.5 md:px-7">
        {links.filter(({ href }) => mayOpen(role, href)).map(({ section, href, label }) => (
          <Link
            key={section}
            href={href}
            aria-current={section === current ? "page" : undefined}
            className={`inline-flex h-10 items-center rounded-full px-3.5 text-[15px] font-medium transition-colors duration-150 hover:bg-soft ${
              section === current ? "bg-soft" : ""
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
