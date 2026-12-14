import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { dayStockPath, limitsPath, schedulePath, settingsPath, suggestionsPath } from "@/staff/paths";

type Part = "products" | "schedule" | "day" | "suggestions" | "limits";

/** The sub-navigation of every settings page: Products, the Standard Schedule, one day's Counter Stock, the suggestions, the limits. */
export async function SettingsNav({ current }: { current: Part }) {
  const t = await getTranslations("Settings");
  const parts: { part: Part; href: string }[] = [
    { part: "products", href: settingsPath() },
    { part: "schedule", href: schedulePath() },
    { part: "day", href: dayStockPath() },
    { part: "suggestions", href: suggestionsPath() },
    { part: "limits", href: limitsPath() },
  ];

  return (
    <nav aria-label={t("menu")} className="mb-6 flex flex-wrap gap-2">
      {parts.map(({ part, href }) => (
        <Link
          key={part}
          href={href}
          aria-current={part === current ? "page" : undefined}
          className={`rounded-xl px-3 py-2 ${
            part === current ? "bg-accent font-semibold text-white" : "border border-line text-ink transition-colors duration-150 hover:bg-soft"
          }`}
        >
          {t(part)}
        </Link>
      ))}
    </nav>
  );
}
