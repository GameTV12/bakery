import Link from "next/link";
import { getTranslations } from "next-intl/server";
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
    <header className="border-b border-amber-200 bg-white px-4 py-3">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="text-2xl font-bold text-amber-900">Bakery8</span>
        <form action={signOut} className="flex items-center gap-3">
          <span className="text-stone-700">{t("signedIn", { name })}</span>
          <button type="submit" className="rounded border border-stone-400 px-3 py-2 hover:bg-stone-100">
            {t("signOut")}
          </button>
        </form>
      </div>
      <nav aria-label={t("menu")} className="mx-auto mt-2 flex max-w-3xl flex-wrap gap-2">
        {links.filter(({ href }) => mayOpen(role, href)).map(({ section, href, label }) => (
          <Link
            key={section}
            href={href}
            aria-current={section === current ? "page" : undefined}
            className={`rounded px-4 py-2 font-semibold ${
              section === current ? "bg-amber-800 text-white" : "border border-amber-800 text-amber-900 hover:bg-amber-100"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
