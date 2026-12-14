import { getTranslations } from "next-intl/server";

/** The Staff pages keep the demo footer that the root layout used to give every page. The Customer pages have their own. */
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("Footer");

  return (
    <>
      {children}
      <footer className="mt-auto border-t border-amber-200 px-4 py-6 print:mt-2 print:py-1 text-center text-sm text-stone-600">
        {t("demo")}
      </footer>
    </>
  );
}
