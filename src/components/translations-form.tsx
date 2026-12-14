import { getTranslations } from "next-intl/server";
import { saveProductTranslations } from "@/catalog/actions";
import { PRODUCT_DESCRIPTION_MAX, PRODUCT_NAME_MAX } from "@/catalog/fields";
import type { ProductDetails } from "@/catalog/service";
import { ENDONYMS, TRANSLATED_LOCALES, type TranslatedLocale } from "@/i18n/locale";
import { ActionForm } from "./action-form";
import { BADGE, FIELD } from "./staff-look";

/** The translations of a Product, as the model wrote them or the owner typed them: a name and a description per language. */
export async function TranslationsForm({ product }: { product: ProductDetails }) {
  const t = await getTranslations("ProductEditor");
  const tSettings = await getTranslations("Settings");
  const tooLong = Object.fromEntries(
    TRANSLATED_LOCALES.map((locale) => [
      locale,
      t("translationTooLong", { language: ENDONYMS[locale], nameMax: PRODUCT_NAME_MAX, descriptionMax: PRODUCT_DESCRIPTION_MAX }),
    ]),
  ) as Record<TranslatedLocale, string>;

  return (
    <ActionForm
      action={saveProductTranslations}
      labels={{ submit: t("saveTranslations"), submitting: tSettings("saving"), saved: tSettings("saved") }}
      errors={{ ...tooLong, stale: t("stale"), notFound: tSettings("notFound") }}
      className="rounded-xl border border-line bg-card p-4"
    >
      <fieldset key={JSON.stringify(product.translations)} className="space-y-6">
        <input type="hidden" name="id" value={product.id} />
        {/* The Czech text these translations are for: a form that is older than a change of it is refused. */}
        <input type="hidden" name="sourceName" value={product.name} />
        <input type="hidden" name="sourceDescription" value={product.description} />
        {TRANSLATED_LOCALES.map((locale) => (
          <fieldset key={locale} className="space-y-3">
            <legend className="text-lg font-semibold">
              {ENDONYMS[locale]}
              {product.missing.includes(locale) && (
                <span className={`ml-2 ${BADGE}`}>{t("missing")}</span>
              )}
            </legend>
            <label className="block">
              <span>
                {t("translationName")}
                <span className="sr-only"> ({ENDONYMS[locale]})</span>
              </span>
              <input type="text" lang={locale} name={`${locale}_name`} defaultValue={product.translations[locale].name} className={FIELD} />
            </label>
            <label className="block">
              <span>
                {t("translationDescription")}
                <span className="sr-only"> ({ENDONYMS[locale]})</span>
              </span>
              <textarea
                lang={locale}
                name={`${locale}_description`}
                rows={3}
                defaultValue={product.translations[locale].description}
                className={FIELD}
              />
            </label>
          </fieldset>
        ))}
      </fieldset>
    </ActionForm>
  );
}
