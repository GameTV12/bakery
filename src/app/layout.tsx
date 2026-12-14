import type { Metadata } from "next";
import { Inter, Lora } from "next/font/google";
import { getLocale, getTranslations } from "next-intl/server";
import { TelegramMiniApp } from "@/components/telegram-mini-app";
import "./globals.css";

// Self-hosted at build time: the browser makes no request to Google. Variable fonts, so no weight list. The options
// must be literals written in place (the font loader reads them at build time).
const inter = Inter({ subsets: ["latin", "latin-ext", "vietnamese", "cyrillic"], variable: "--font-inter", display: "swap" });
const lora = Lora({ subsets: ["latin", "latin-ext", "vietnamese", "cyrillic"], variable: "--font-lora", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Header");
  return { title: t("name"), description: t("description") };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${inter.variable} ${lora.variable}`}>
      <body className="font-sans flex min-h-screen flex-col bg-cream text-ink print:block print:min-h-0 print:bg-white">
        <TelegramMiniApp>{children}</TelegramMiniApp>
      </body>
    </html>
  );
}
