import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SIGN_IN_PATH } from "@/staff/paths";

const PHOTO_CREDITS_PATH = "/zdroje-fotografii";
const LINK = "underline underline-offset-2 transition-colors duration-150 hover:text-accent";

/** The footer of the Customer pages: the demo note, the photo credits and the way in for Staff. */
export async function SiteFooter() {
  const t = await getTranslations("Footer");

  return (
    <footer className="mt-auto border-t border-line text-[13px] text-muted">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 md:flex-row md:items-center md:justify-between md:px-7">
        <p>
          {t("demo")} {t("demoReset")}
        </p>
        <nav className="flex gap-4">
          <Link href={PHOTO_CREDITS_PATH} className={LINK}>
            {t("photos")}
          </Link>
          <Link href={SIGN_IN_PATH} className={LINK}>
            {t("staff")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
