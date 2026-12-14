import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ActionForm } from "@/components/action-form";
import { SettingsNav } from "@/components/settings-nav";
import { StaffHeader } from "@/components/staff-header";
import { NUMBER_FIELD } from "@/components/staff-look";
import { pickupTimeLabel } from "@/i18n/pickup";
import { weekdayShort } from "@/i18n/weekday";
import { getServices } from "@/lib/services";
import { deleteRun, saveRun } from "@/schedule/actions";
import { COUNTER_STOCK_MAX, CUTOFF_HOURS_MAX } from "@/schedule/fields";
import { productSchedule, type ScheduleRun } from "@/schedule/service";
import { requireStaff } from "@/staff/guard";
import { parseId, schedulePath } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – várky výrobku", robots: { index: false, follow: false } };

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

export default async function ProductRunsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(id === null ? schedulePath() : schedulePath(id));
  if (id === null) notFound();

  const product = await productSchedule(getServices().db, id);
  if (!product) notFound();

  const t = await getTranslations("RunEditor");
  const tSettings = await getTranslations("Settings");

  const fields = (run: ScheduleRun | null) => (
    <>
      <input type="hidden" name="product" value={product.id} />
      {run && <input type="hidden" name="run" value={run.id} />}
      <label className="block">
        <span className="font-semibold">{t("ovenTime")}</span>
        <input type="time" name="ovenTime" defaultValue={run?.ovenTime ?? ""} className={NUMBER_FIELD} />
      </label>
      <fieldset>
        <legend className="font-semibold">{t("weekdays")}</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {WEEKDAYS.map((day) => (
            <label key={day} className="flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-line px-3">
              <input type="checkbox" name="weekday" value={day} defaultChecked={run ? run.weekdays.includes(day) : true} className="h-5 w-5" />
              {weekdayShort(day)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="font-semibold">{t("cutoffHours")}</span>
        <input type="text" inputMode="numeric" name="cutoffHours" defaultValue={run?.cutoffHours ?? 12} className={NUMBER_FIELD} />
      </label>
      {product.madeToOrder ? (
        <input type="hidden" name="counterStock" value="0" />
      ) : (
        <label className="block">
          <span className="font-semibold">{t("counterStock")}</span>
          <input type="text" inputMode="numeric" name="counterStock" defaultValue={run?.counterStock ?? 0} className={NUMBER_FIELD} />
        </label>
      )}
    </>
  );

  const errors = {
    ovenTime: t("errors.ovenTime"),
    weekdays: t("errors.weekdays"),
    cutoffHours: t("errors.cutoffHours", { max: CUTOFF_HOURS_MAX }),
    counterStock: t("errors.counterStock", { max: COUNTER_STOCK_MAX }),
    madeToOrder: t("errors.madeToOrder"),
    reserved: t("errors.reserved", { max: CUTOFF_HOURS_MAX }),
    notFound: tSettings("notFound"),
  };

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{product.name}</h1>
        <SettingsNav current="schedule" />
        <p className="mb-2">
          <Link href={schedulePath()} className="text-accent underline">
            {t("back")}
          </Link>
        </p>
        <p className="mb-2 text-ink">{t("hint")}</p>
        <p className="mb-6 text-ink">{t("takeOver")}</p>

        <div className="space-y-6">
          {product.runs.map((run) => (
            <section key={run.id} aria-labelledby={`run-${run.id}`} className="rounded-xl border border-line bg-card p-4">
              <h2 id={`run-${run.id}`} className="mb-3 text-xl font-semibold">
                {t("runTitle", { time: pickupTimeLabel(run.ovenTime) })}
              </h2>
              <ActionForm action={saveRun} errors={errors} labels={{ submit: tSettings("save"), submitting: tSettings("saving"), saved: tSettings("saved") }}>
                <fieldset key={JSON.stringify(run)} className="space-y-4">
                  {fields(run)}
                </fieldset>
              </ActionForm>
              <ActionForm
                action={deleteRun}
                look="danger"
                errors={errors}
                labels={{ submit: t("remove"), submitting: t("removing") }}
              >
                <input type="hidden" name="run" value={run.id} />
              </ActionForm>
            </section>
          ))}

          <section aria-labelledby="add-run" className="rounded-xl border border-line bg-card p-4">
            <h2 id="add-run" className="mb-3 text-xl font-semibold">
              {t("addTitle")}
            </h2>
            <ActionForm action={saveRun} errors={errors} labels={{ submit: t("add"), submitting: t("adding") }}>
              {/* A new run starts from the defaults again once it is added. */}
              <fieldset key={product.runs.map((run) => run.id).join(",")} className="space-y-4">
                {fields(null)}
              </fieldset>
            </ActionForm>
          </section>
        </div>
      </main>
    </>
  );
}
