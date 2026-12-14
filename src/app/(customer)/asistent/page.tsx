import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { addToCart, changeQuantity, removeLine } from "@/cart/actions";
import { readCart } from "@/cart/cookie";
import { CHAT_KEY } from "@/assistant/stored-chat";
import { AssistantChat } from "@/components/assistant-chat";
import { getServices } from "@/lib/services";

// The chat's cards say what is in the cart, which depends on the cookie: never prerender it.
export const dynamic = "force-dynamic";

/**
 * The AI assistant page: the chat in a centred column. Its conversation is kept in `sessionStorage` (`CHAT_KEY`), so it
 * survives a trip to the menu and a reload, and the chat widget of ticket 05 shows the same one. The chat's heading is
 * the page's h1.
 */
export default async function AssistantPage() {
  const messages = await getMessages();
  const cart = await readCart();
  // Every line of every cart, with the cart's index: the assistant's cards change the cart through it.
  const lines = cart.carts.flatMap((c, cartIndex) => c.lines.map((l) => ({ cart: cartIndex, ...l })));

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-7">
      <div className="mx-auto max-w-[760px]">
        <NextIntlClientProvider messages={{ Assistant: messages.Assistant, ProductPhoto: messages.ProductPhoto }}>
          <AssistantChat
            endpoint="/api/assistant"
            actions={{ add: addToCart, set: changeQuantity, remove: removeLine }}
            lines={lines}
            voice={getServices().speech.available}
            storageKey={CHAT_KEY}
            headingLevel={1}
          />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
