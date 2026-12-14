import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { listCatalog } from "@/catalog/service";
import { ProductForm } from "@/components/product-form";
import { SettingsNav } from "@/components/settings-nav";
import { StaffHeader } from "@/components/staff-header";
import { getServices } from "@/lib/services";
import { requireStaff } from "@/staff/guard";
import { newProductPath, settingsPath } from "@/staff/paths";

// The settings show live data and the signed-in Staff member: never prerender or cache them.
export const dynamic = "force-dynamic";

// Saving calls the model, which takes seconds.
export const maxDuration = 60;

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – nový výrobek", robots: { index: false, follow: false } };

export default async function NewProductPage() {
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(newProductPath());

  const t = await getTranslations("ProductEditor");
  const tProducts = await getTranslations("Products");
  const categories = (await listCatalog(getServices().db)).map(({ id, name }) => ({ id, name }));

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="settings" />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <h1 className="mb-3 font-serif text-3xl font-semibold">{t("newTitle")}</h1>
        <SettingsNav current="products" />
        <p className="mb-4 text-ink">{tProducts("hint")}</p>
        <p className="mb-4">
          <Link href={settingsPath()} className="text-accent underline">
            {t("back")}
          </Link>
        </p>
        <ProductForm product={null} categories={categories} />
      </main>
    </>
  );
}
