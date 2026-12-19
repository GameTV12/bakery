import { ASSISTANT_ANSWER, type AssistantAnswer } from "../../src/assistant/prompt";
import { createFakeModel, type FakeModel, type ModelCall } from "../../src/lib/model";

/**
 * Scripts for the assistant's fake model. `scripted(...)` answers the first call with the first item,
 * the second with the second, and so on. An item is an answer (missing properties get defaults), a
 * function that gets the call and gives an answer or throws, or an Error (a model that is down).
 * The fake checks the answer with the schema like the real one, so an item of the wrong shape is
 * invalid output. A call beyond the script is a model that is down.
 */

type Item = Partial<AssistantAnswer> | Error | ((call: ModelCall<unknown>) => unknown);

type Entry = AssistantAnswer["requests"][number];

/** A complete answer: a reply in Czech, nothing found, nothing refused, no question. */
export function answer(parts: Partial<AssistantAnswer> = {}): AssistantAnswer {
  return { reply: "Tady je, co mám.", language: "cs", requests: [], matches: [], refused: [], question: null, options: [], ...parts };
}

/** One entry of `requests`. */
export function request(number: number, action: Entry["action"], phrase: string, more: Partial<Entry> = {}): Entry {
  return { request: number, action, phrase, description: phrase, quantity: null, product_id: null, ...more };
}

/** One entry of `matches`. */
export function match(requestNumber: number, productId: number, certainty = 90): AssistantAnswer["matches"][number] {
  return { request: requestNumber, product_id: productId, certainty };
}

/** One entry of `refused`: the Customer does not want this Product for the request. */
export function refuse(requestNumber: number, productId: number): AssistantAnswer["refused"][number] {
  return { request: requestNumber, product_id: productId };
}

export function scripted(...items: Item[]): FakeModel {
  const queue = [...items];
  return createFakeModel({
    [ASSISTANT_ANSWER]: (call) => {
      const item = queue.shift();
      if (item === undefined) throw new Error("The script has no more answers");
      if (item instanceof Error) throw item;
      if (typeof item === "function") return item(call);
      return answer(item);
    },
  });
}
