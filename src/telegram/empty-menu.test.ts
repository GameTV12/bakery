import { describe, expect, it } from "vitest";
import { scripted } from "../../tests/support/assistant";
import { say, setUpBot, shown } from "../../tests/support/telegram";

const bot = setUpBot({ menu: false });

describe("a menu without Products", () => {
  it("says that the menu is being prepared, with no buttons", async () => {
    await say("/menu");

    expect(shown(bot.telegram)).toEqual([{ kind: "message", text: "Nabídka se právě připravuje.", buttons: [] }]);
  });

  it("offers no buttons either when the assistant is unavailable", async () => {
    bot.useModel(scripted(new Error("down")));

    await say("koláč");

    expect(shown(bot.telegram)).toEqual([
      { kind: "message", text: "AI pomocník je teď přetížený, vyberte prosím z menu", buttons: [] },
    ]);
  });
});
