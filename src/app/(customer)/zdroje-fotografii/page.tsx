import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { DEMO_CATALOG } from "@/db/demo-data";
import { DEMO_PRODUCT_TRANSLATIONS } from "@/db/demo-translations";
import { PHOTO_SOURCES } from "@/db/photo-sources";
import { type Locale } from "@/i18n/locale";
import { PRODUCT_PHOTO_HEIGHT, PRODUCT_PHOTO_WIDTH, productPhotoPath } from "@/db/photos";

const NAMES = new Map(DEMO_CATALOG.flatMap((category) => category.products.map((p) => [p.slug, p.name] as const)));

/** The name the menu shows: the Czech demo name in Czech, the demo translation in the other languages. */
function nameOf(slug: string, locale: Locale): string {
  if (locale === "cs") return NAMES.get(slug) ?? slug;
  return DEMO_PRODUCT_TRANSLATIONS[slug]?.[locale].name ?? NAMES.get(slug) ?? slug;
}

const LINK = "underline underline-offset-2 transition-colors duration-150 hover:text-accent";

/**
 * The photo credits: one entry for every Product's stock photo, in catalog order, with its author, a link to the photo's
 * page and to its license, and a note when the photo was cropped (and, for CC BY-SA, that the cropped version is shared
 * under the same license). The Product names are the demo names in the visitor's language (the Czech ones in Czech), as the menu shows them.
 */
export default async function PhotoCreditsPage() {
  const t = await getTranslations("PhotoCredits");
  const locale = (await getLocale()) as Locale;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
      <h1 className="font-serif text-[30px] font-semibold md:text-[40px]">{t("title")}</h1>
      <p className="mt-3 max-w-[760px] text-[15px] text-muted">{t("intro")}</p>

      <ul data-testid="photo-credits" className="mt-6 grid gap-[18px] md:grid-cols-2">
        {PHOTO_SOURCES.map((photo) => {
          const name = nameOf(photo.slug, locale);
          return (
            <li key={photo.slug} className="flex gap-3 rounded-[14px] border border-line bg-card p-3">
              {/* The name is next to the thumbnail, so the picture has no alt text of its own. */}
              <Image
                src={productPhotoPath(photo.slug)}
                alt=""
                width={PRODUCT_PHOTO_WIDTH}
                height={PRODUCT_PHOTO_HEIGHT}
                unoptimized
                loading="lazy"
                className="h-[72px] w-24 shrink-0 rounded-lg bg-soft object-cover"
              />
              <div className="min-w-0 text-[13px] text-muted">
                <h2 className="font-serif text-[18px] font-semibold text-ink">{name}</h2>
                <p>
                  {t("author")}: {photo.author}
                </p>
                <p>
                  {t("source")}:{" "}
                  <a href={photo.page} className={LINK}>
                    {photo.source}
                  </a>
                </p>
                <p>
                  {t("license")}:{" "}
                  <a href={photo.licenseUrl} className={LINK}>
                    {photo.license}
                  </a>
                  {photo.cropped && <span>, {t("cropped")}</span>}
                </p>
                {photo.cropped && photo.license.startsWith("CC BY-SA") && <p>{t("shareAlike")}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
