import type { Locale } from "@/i18n/locale";

declare module "use-intl" {
  interface AppConfig {
    Locale: Locale;
  }
}
