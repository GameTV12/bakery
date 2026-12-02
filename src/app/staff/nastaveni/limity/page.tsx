import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { SettingsNav } from "@/components/settings-nav";
import { StaffHeader } from "@/components/staff-header";
import { NUMBER_FIELD } from "@/components/staff-look";
import { formatKc } from "@/lib/money";
import { getServices } from "@/lib/services";
import { changeLimits } from "@/settings/actions";
import { LIMIT_RANGES } from "@/settings/fields";
import { loadSettings } from "@/settings/service";
import { requireStaff } from "@/staff/guard";
import { limitsPath } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – limity", robots: { index: false, follow: false } };

export default async function LimitsPage() {
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(limitsPath());

  const t = await getTranslations("Limits");
  const tSettings = await getTranslations("Settings");
  const settings = await loadSettings(getServices().db);

  // What the owner reads: totals in Kč, not in haléře.
  const range = (field: keyof typeof LIMIT_RANGES, inKc = false) => {
    const [min, max] = LIMIT_RANGES[field];
    return inKc ? { min: min / 100, max: max / 100 } : { min, max };
  };
  const errors = {
    newCustomerTotalMinor: t("errors.newCustomerTotalMinor", range("newCustomerTotalMinor", true)),
    newCustomerPiecesPerProduct: t("errors.newCustomerPiecesPerProduct", range("newCustomerPiecesPerProduct")),
    regularTotalMinor: t("errors.regularTotalMinor", range("regularTotalMinor", true)),
    noShowLimit: t("errors.noShowLimit", range("noShowLimit")),
    noShowDays: t("errors.noShowDays", range("noShowDays")),
    prepaidTotalMinor: t("errors.prepaidTotalMinor", range("prepaidTotalMinor", true)),
    afterCutoffSharePercent: t("errors.afterCutoffSharePercent", range("afterCutoffSharePercent")),
    order: t("errors.order"),
  };

  const field = (label: string, name: string, value: string | number, inputMode: "numeric" | "decimal" = "numeric") => (
    <label className="block">
      <span className="font-semibold">{label}</span>
      <input type="text" inputMode={inputMode} name={name} defaultValue={value} className={NUMBER_FIELD} />
    </label>
  );

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 text-3xl font-bold">{t("title")}</h1>
        <SettingsNav current="limits" />
        <p className="mb-4 text-stone-700">{t("hint")}</p>

        <ActionForm
          action={changeLimits}
          errors={errors}
          labels={{ submit: tSettings("save"), submitting: tSettings("saving"), saved: tSettings("saved") }}
          className="rounded-lg bg-white p-4 shadow-sm"
        >
          <fieldset key={JSON.stringify(settings)} className="space-y-6">
            <fieldset className="space-y-3">
              <legend className="text-lg font-semibold text-amber-900">{t("newCustomerGroup")}</legend>
              {field(t("newTotal"), "newCustomerTotal", formatKc(settings.newCustomerTotalMinor), "decimal")}
              {field(t("newPieces"), "newCustomerPieces", settings.newCustomerPiecesPerProduct)}
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="text-lg font-semibold text-amber-900">{t("regularGroup")}</legend>
              {field(t("regularTotal"), "regularTotal", formatKc(settings.regularTotalMinor), "decimal")}
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="text-lg font-semibold text-amber-900">{t("noShowGroup")}</legend>
              {field(t("noShowLimit"), "noShowLimit", settings.noShowLimit)}
              {field(t("noShowDays"), "noShowDays", settings.noShowDays)}
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="text-lg font-semibold text-amber-900">{t("prepaidGroup")}</legend>
              {field(t("prepaidTotal"), "prepaidTotal", formatKc(settings.prepaidTotalMinor), "decimal")}
              <p className="text-stone-600">{t("prepaidNote")}</p>
            </fieldset>
            <fieldset className="space-y-3">
              <legend className="text-lg font-semibold text-amber-900">{t("afterCutoffGroup")}</legend>
              {field(t("afterCutoffShare"), "afterCutoffShare", settings.afterCutoffSharePercent)}
            </fieldset>
          </fieldset>
        </ActionForm>
      </main>
    </>
  );
}
