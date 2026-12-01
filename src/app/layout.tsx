import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { TelegramMiniApp } from "@/components/telegram-mini-app";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Header");
  return { title: t("name"), description: t("description") };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const t = await getTranslations("Footer");

  return (
    <html lang={locale}>
      <body className="flex min-h-screen flex-col bg-amber-50 print:block print:min-h-0 text-stone-900">
        <TelegramMiniApp>{children}</TelegramMiniApp>
        <footer className="mt-auto border-t border-amber-200 px-4 py-6 print:mt-2 print:py-1 text-center text-sm text-stone-600">
          {t("demo")}
        </footer>
      </body>
    </html>
  );
}
