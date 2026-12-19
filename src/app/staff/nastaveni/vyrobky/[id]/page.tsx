import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getProduct, listCatalog } from "@/catalog/service";
import { ProductForm } from "@/components/product-form";
import { ProductPhoto } from "@/components/product-photo";
import { RecipeForm } from "@/components/recipe-form";
import { RunLine } from "@/components/run-line";
import { SettingsNav } from "@/components/settings-nav";
import { StaffHeader } from "@/components/staff-header";
import { TranslationsForm } from "@/components/translations-form";
import { getServices } from "@/lib/services";
import { INGREDIENT_AMOUNT_MAX, INGREDIENT_NAME_MAX } from "@/recipes/fields";
import { getRecipe, ingredientNames } from "@/recipes/service";
import { productSchedule } from "@/schedule/service";
import { requireStaff } from "@/staff/guard";
import { parseId, productPath, schedulePath, settingsPath } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Saving calls the model, which takes seconds.
export const maxDuration = 60;

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – výrobek", robots: { index: false, follow: false } };

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(id === null ? settingsPath() : productPath(id));
  if (id === null) notFound();

  const { db } = getServices();
  const product = await getProduct(db, id);
  if (!product) notFound();

  const t = await getTranslations("ProductEditor");
  const categories = (await listCatalog(db)).map((category) => ({ id: category.id, name: category.name }));
  const schedule = await productSchedule(db, id);
  const tRecipe = await getTranslations("Recipe");
  const tSettings = await getTranslations("Settings");
  const [recipe, names] = await Promise.all([getRecipe(db, id), ingredientNames(db)]);

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{product.name}</h1>
        <SettingsNav current="products" />
        <p className="mb-4">
          <Link href={settingsPath()} className="text-accent underline">
            {t("back")}
          </Link>
        </p>

        {product.photo && (
          <div className="mb-4 max-w-xs overflow-hidden rounded-lg">
            <ProductPhoto src={product.photo} alt={product.name} />
          </div>
        )}
        <ProductForm product={product} categories={categories} />

        <h2 className="mb-2 mt-8 text-2xl font-semibold">{t("translations")}</h2>
        {product.missing.length > 0 && <p className="mb-3 rounded-xl bg-soft px-4 py-3 text-soft-ink">{t("missingHint")}</p>}
        <TranslationsForm product={product} />

        <h2 className="mb-2 mt-8 text-2xl font-semibold">
          {tRecipe("title")} <span className="text-base font-normal text-muted">({tRecipe("hint")})</span>
        </h2>
        <p className="mb-3 text-ink">{tRecipe("help")}</p>
        <RecipeForm
          productId={id}
          lines={recipe}
          names={names}
          labels={{
            ingredient: tRecipe("ingredient"),
            amount: tRecipe("amount"),
            unit: tRecipe("unit"),
            row: tRecipe.raw("row"),
            add: tRecipe("add"),
            remove: tRecipe("remove"),
            save: tRecipe("save"),
            saving: tRecipe("saving"),
            saved: tRecipe("saved"),
            errors: {
              name: tRecipe("errors.name", { max: INGREDIENT_NAME_MAX }),
              amount: tRecipe("errors.amount", { max: INGREDIENT_AMOUNT_MAX }),
              unit: tRecipe("errors.unit"),
              duplicate: tRecipe("errors.duplicate"),
              notFound: tSettings("notFound"),
            },
          }}
        />

        <h2 className="mb-2 mt-8 text-2xl font-semibold">{t("runs")}</h2>
        {schedule && schedule.runs.length > 0 ? (
          <ul className="mb-3 space-y-1">
            {schedule.runs.map((run) => (
              <li key={run.id}>
                <RunLine run={run} madeToOrder={product.madeToOrder} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3">{t("noRuns")}</p>
        )}
        <p>
          <Link href={schedulePath(id)} className="text-accent underline">
            {t("editRuns")}
          </Link>
        </p>
      </main>
    </>
  );
}
