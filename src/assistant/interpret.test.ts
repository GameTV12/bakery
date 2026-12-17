import { describe, expect, it } from "vitest";
import { answer, match, request } from "../../tests/support/assistant";
import type { AssistantProduct } from "./catalog";
import type { OpenRequest } from "./conversation";
import { interpretAnswer, type RoomFor } from "./interpret";

const product = (id: number): AssistantProduct => ({
  id,
  category: { cs: "Pečivo" },
  name: { cs: `Produkt ${id}` },
  description: { cs: "" },
  searchDescriptors: {},
  priceMinor: 1000,
  photo: null,
});
const catalog = Array.from({ length: 42 }, (_, i) => product(i + 1));

function interpret(parts: Parameters<typeof answer>[0], requests: OpenRequest[] = []) {
  const asked: number[] = [];
  const room: RoomFor = (productId) => {
    asked.push(productId);
    return { fits: true, left: 99, next: null };
  };
  const interpretation = interpretAnswer(answer(parts), { text: "chci něco", catalog, carts: [], requests, room });
  return { interpretation, asked };
}

describe("interpretAnswer: bounded work for a model answer", () => {
  it("checks the room of at most 10 Products for a request, the most certain ones", () => {
    const matches = catalog.map((p) => match(1, p.id, 100 - p.id));
    const { interpretation, asked } = interpret({ requests: [request(1, "new", "rohlík")], matches });

    expect(asked).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(interpretation.cards.map((card) => card.product.id)).toEqual([1, 2, 3, 4]);
  });

  it("leaves the Products the Customer refused out before it counts the 10", () => {
    const open: OpenRequest = { id: 1, phrase: "rohlík", description: "rohlík", quantity: 1, shown: [], rejected: [1, 2, 3, 4, 5] };
    const matches = catalog.map((p) => match(1, p.id, 100 - p.id));
    const { asked } = interpret({ requests: [request(1, "refine", "rohlík")], matches }, [open]);

    expect(asked).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it("lists at most 10 phrases of the requests it did not handle", () => {
    const requests = Array.from({ length: 30 }, (_, i) => request(i + 1, "new", `věc ${i + 1}`));
    const { interpretation } = interpret({ requests });

    const tooMany = interpretation.notices.find((notice) => notice.kind === "too_many");
    expect(tooMany).toEqual({ kind: "too_many", phrases: Array.from({ length: 10 }, (_, i) => `věc ${i + 11}`) });
  });
});
