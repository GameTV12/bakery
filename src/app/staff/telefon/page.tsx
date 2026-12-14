import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { PhoneCreated } from "@/components/phone-created";
import { PhoneEntry } from "@/components/phone-entry";
import type { PhoneMenu } from "@/components/phone-menu-picker";
import { StaffHeader } from "@/components/staff-header";
import { loadAvailabilityInput } from "@/db/availability";
import { getMenu } from "@/db/menu";
import { DEFAULT_LOCALE } from "@/i18n/locale";
import { formatPrice } from "@/i18n/price";
import { earliestPickup } from "@/lib/availability";
import { now } from "@/lib/clock";
import { getServices } from "@/lib/services";
import { planDraft } from "@/phone-entry/plan";
import { getCounterReservation } from "@/reservations/counter";
import { enteredByStaff } from "@/reservations/channel";
import { requireStaff } from "@/staff/guard";
import { parseId, phoneEntryPath } from "@/staff/paths";

// The screen shows live data and the signed-in Staff member: never prerender or cache it.
export const dynamic = "force-dynamic";

// Staff only, and nothing for a search engine.
export const metadata: Metadata = { title: "Bakery8 – rezervace po telefonu", robots: { index: false, follow: false } };

// The Staff screens are Czech whatever language the browser asks for (the proxy marks the request, `resolveLocale` answers cs).
const LOCALE = DEFAULT_LOCALE;

export default async function PhoneEntryPage({ searchParams }: { searchParams: Promise<{ hotovo?: string | string[] }> }) {
  const { hotovo } = await searchParams;
  const createdId = typeof hotovo === "string" ? parseId(hotovo) : null;
  // Every Staff page checks the session itself: the proxy is not the only line of defence.
  const staff = await requireStaff(createdId === null ? phoneEntryPath() : phoneEntryPath(createdId));

  const t = await getTranslations("PhoneEntry");
  const messages = await getMessages();
  const { db } = getServices();
  const input = await loadAvailabilityInput(db, now());
  const [menu, found] = await Promise.all([getMenu(db, LOCALE), createdId === null ? null : getCounterReservation(db, createdId, LOCALE)]);
  // Only a Reservation that Staff entered is shown as "created": the address must not open anybody else's.
  const created = found && enteredByStaff(found.channel) ? found : null;

  const phoneMenu: PhoneMenu = menu.map((category) => ({
    id: category.id,
    name: category.name,
    products: category.products.map((product) => ({
      id: product.id,
      name: product.name,
      price: formatPrice(product.priceMinor, LOCALE),
      priceMinor: product.priceMinor,
      bookable: earliestPickup(input, [{ productId: product.id, quantity: 1 }]) !== null,
    })),
  }));

  return (
    <>
      <StaffHeader name={staff.name} role={staff.role} current="phone" />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
        <h1 className="mb-1 font-serif text-3xl font-semibold">{t("title")}</h1>
        <p className="mb-4 text-ink">{t("intro")}</p>

        {created && <PhoneCreated reservation={created} />}

        <NextIntlClientProvider
          messages={{
            // The chat is the website's, with the words of the phone entry where they differ ("rezervace" for "košík").
            Assistant: { ...messages.Assistant, ...messages.PhoneAssistant },
            PhoneEntry: messages.PhoneEntry,
            ProductPhoto: messages.ProductPhoto,
          }}
        >
          {/* A new key after a Reservation was created: the chat and the fields start empty for the next call. (The draft is
              emptied by `phoneDraft.clear()`, which the screen calls when the Reservation is created.) */}
          <PhoneEntry key={created?.id ?? "new"} menu={phoneMenu} initialPlan={planDraft(input, { lines: [], pickup: null })} />
        </NextIntlClientProvider>
      </main>
    </>
  );
}
