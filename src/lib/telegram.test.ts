import { describe, expect, it, vi } from "vitest";
import { createTelegram, TelegramError } from "./telegram";

const TOKEN = "123456:SECRET-token_value";

/** A Bot API answer as the server sends it. */
const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));
const ok = (result: unknown = true) => answer({ ok: true, result });

type Call = [url: string, init: RequestInit];
const firstCall = (fetchFn: ReturnType<typeof answer>) => fetchFn.mock.calls[0] as unknown as Call;

describe("the real Telegram client", () => {
  it("posts the parameters as JSON to the method's URL and gives back the result", async () => {
    const fetchFn = ok({ message_id: 77 });

    const sent = await createTelegram({ token: TOKEN }, fetchFn).sendMessage({ chat_id: 1001, text: "Ahoj" });

    expect(sent).toEqual({ message_id: 77 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = firstCall(fetchFn);
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ chat_id: 1001, text: "Ahoj" });
  });

  const methods: [method: string, params: object][] = [
    ["sendMessage", { chat_id: 1, text: "Ahoj", reply_markup: { inline_keyboard: [[{ text: "Ano", callback_data: "menu" }]] } }],
    ["sendPhoto", { chat_id: 1, photo: "https://x.cz/a.jpg", caption: "c", reply_markup: { inline_keyboard: [[{ text: "Ano", callback_data: "menu" }]] } }],
    ["editMessageText", { chat_id: 1, message_id: 5, text: "t", reply_markup: { inline_keyboard: [] } }],
    ["editMessageReplyMarkup", { chat_id: 1, message_id: 5, reply_markup: { inline_keyboard: [] } }],
    ["deleteMessage", { chat_id: 1, message_id: 5 }],
    ["answerCallbackQuery", { callback_query_id: "q1", text: "ok" }],
    ["sendChatAction", { chat_id: 1, action: "typing" }],
    ["setWebhook", { url: "https://x.cz/hook", secret_token: "s", allowed_updates: ["message", "callback_query"] }],
    ["setMyCommands", { commands: [{ command: "menu", description: "d" }], language_code: "en" }],
    ["getFile", { file_id: "AwACAgIAAxkBAAID" }],
    ["setChatMenuButton", { menu_button: { type: "web_app", text: "Bakery8", web_app: { url: "https://x.cz/" } } }],
  ];

  it.each(methods)("calls %s by its own name, with exactly its parameters as the JSON body", async (method, params) => {
    const fetchFn = ok();
    const client = createTelegram({ token: TOKEN }, fetchFn) as unknown as Record<string, (params: object) => Promise<unknown>>;

    await client[method](params);

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = firstCall(fetchFn);
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/${method}`);
    expect(JSON.parse(init.body as string)).toEqual(params);
  });

  it("covers every method of the client", () => {
    const client = createTelegram({ token: TOKEN }, ok());

    // downloadFile is not a method of the Bot API: it has a test of its own.
    expect(Object.keys(client).sort()).toEqual([...methods.map(([method]) => method), "downloadFile"].sort());
  });

  it("gives back what getFile answered: the path and the size of the file", async () => {
    const found = await createTelegram({ token: TOKEN }, ok({ file_id: "f", file_unique_id: "u", file_size: 9800, file_path: "voice/file_1.oga" })).getFile({ file_id: "f" });

    expect(found).toMatchObject({ file_path: "voice/file_1.oga", file_size: 9800 });
  });

  describe("downloading a file", () => {
    const CAP = 1000;
    const bytes = new Uint8Array([1, 2, 3, 250]);
    const file = (body: BodyInit | null = bytes as BodyInit, init?: ResponseInit) => vi.fn(async () => new Response(body, init));

    it("gets the bytes from the file URL of the bot, with a timeout", async () => {
      const fetchFn = file();

      const got = await createTelegram({ token: TOKEN }, fetchFn).downloadFile("voice/file_1.oga", CAP);

      expect(got).toEqual(bytes);
      const [url, init] = firstCall(fetchFn);
      expect(url).toBe(`https://api.telegram.org/file/bot${TOKEN}/voice/file_1.oga`);
      expect(init.method ?? "GET").toBe("GET");
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it("rejects a file that says it is over the cap it was given, and one that is over it whatever it says", async () => {
      const says = file(bytes as BodyInit, { headers: { "content-length": String(CAP + 1) } });
      const lies = file(new Uint8Array(CAP + 1) as BodyInit);
      const exact = file(new Uint8Array(CAP) as BodyInit);

      await expect(createTelegram({ token: TOKEN }, says).downloadFile("a", CAP)).rejects.toMatchObject({ method: "downloadFile", description: "file too big" });
      await expect(createTelegram({ token: TOKEN }, lies).downloadFile("a", CAP)).rejects.toMatchObject({ method: "downloadFile", description: "file too big" });
      expect(await createTelegram({ token: TOKEN }, exact).downloadFile("a", CAP)).toHaveLength(CAP);
    });

    it("stops reading a body that grows past the cap and says nothing about its size", async () => {
      let pulled = 0;
      let cancelled = false;
      const endless = new ReadableStream<Uint8Array>({
        pull(controller) {
          if (++pulled > 100_000) return controller.close();
          controller.enqueue(new Uint8Array(100));
        },
        cancel() {
          cancelled = true;
        },
      });
      const fetchFn = file(endless);

      const error = (await createTelegram({ token: TOKEN }, fetchFn).downloadFile("a", CAP).catch((e: unknown) => e)) as TelegramError;

      expect(error).toMatchObject({ method: "downloadFile", code: 0, description: "file too big" });
      expect(JSON.stringify([error.message, error.stack])).not.toContain(TOKEN);
      expect(cancelled).toBe(true);
      expect(pulled).toBeLessThan(100);
    });

    it("rejects with a TelegramError on a status that is not 200, a network error and a timeout, and never with the token", async () => {
      const missing = file("nope", { status: 404 });
      const down = vi.fn(async (url: unknown) => {
        throw new TypeError(`fetch failed: ${String(url)}`);
      });
      const slow = vi.fn(async () => {
        throw new DOMException("timed out", "TimeoutError");
      });
      const cut = vi.fn(async () => new Response(new ReadableStream({ start: (c) => c.error(new TypeError(`broken ${TOKEN}`)) })));

      const errors = [];
      for (const fetchFn of [missing, down, slow, cut]) {
        errors.push((await createTelegram({ token: TOKEN }, fetchFn).downloadFile("voice/a.oga", CAP).catch((e: unknown) => e)) as TelegramError);
      }

      expect(errors.map((e) => [e.name, e.method, e.code, e.description])).toEqual([
        ["TelegramError", "downloadFile", 404, "bad status"],
        ["TelegramError", "downloadFile", 0, "network error"],
        ["TelegramError", "downloadFile", 0, "timeout"],
        ["TelegramError", "downloadFile", 0, "network error"],
      ]);
      for (const error of errors) expect(JSON.stringify([error.message, error.stack, error.cause])).not.toContain("SECRET-token_value");
    });

    it("rejects without a token, and then sends nothing", async () => {
      const fetchFn = file();

      await expect(createTelegram({ token: undefined }, fetchFn).downloadFile("a", CAP)).rejects.toMatchObject({ method: "downloadFile", code: 0, description: "no bot token" });
      expect(fetchFn).not.toHaveBeenCalled();
    });
  });

  it("rejects with the Bot API's own error", async () => {
    const fetchFn = answer({ ok: false, error_code: 400, description: "Bad Request: message to edit not found" }, 400);

    const error = await createTelegram({ token: TOKEN }, fetchFn)
      .editMessageText({ chat_id: 1, message_id: 5, text: "t" })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TelegramError);
    expect(error).toMatchObject({ method: "editMessageText", code: 400, description: "Bad Request: message to edit not found" });
    expect((error as TelegramError).message).toBe("editMessageText: 400 Bad Request: message to edit not found");
  });

  it("rejects with a TelegramError on an answer that is not JSON, and on a network error", async () => {
    const html = vi.fn(async () => new Response("<html>Bad gateway</html>", { status: 502 }));
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });

    await expect(createTelegram({ token: TOKEN }, html).sendChatAction({ chat_id: 1, action: "typing" })).rejects.toMatchObject({
      name: "TelegramError",
      method: "sendChatAction",
      code: 502,
    });
    await expect(createTelegram({ token: TOKEN }, down).sendChatAction({ chat_id: 1, action: "typing" })).rejects.toMatchObject({
      name: "TelegramError",
      method: "sendChatAction",
      code: 0,
    });
  });

  it("rejects without a token, and then sends nothing", async () => {
    const fetchFn = ok();

    for (const token of [undefined, ""]) {
      await expect(createTelegram({ token }, fetchFn).sendMessage({ chat_id: 1, text: "x" })).rejects.toBeInstanceOf(TelegramError);
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("waits the 429's retry_after (2 seconds) and tries once more", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ ok: false, error_code: 429, description: "Too Many Requests: retry after 2", parameters: { retry_after: 2 } }, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ ok: true, result: { message_id: 9 } }));
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    const sent = await createTelegram({ token: TOKEN }, fetchFn, sleep).sendMessage({ chat_id: 1, text: "x" });

    expect(sent).toEqual({ message_id: 9 });
    expect(sleep).toHaveBeenCalledExactlyOnceWith(2000);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("waits 10 seconds at most: a longer retry_after rejects at once", async () => {
    const waits = (seconds: number) =>
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ ok: false, error_code: 429, description: `Too Many Requests: retry after ${seconds}`, parameters: { retry_after: seconds } }, { status: 429 }))
        .mockResolvedValueOnce(Response.json({ ok: true, result: true }));
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    await createTelegram({ token: TOKEN }, waits(10), sleep).sendChatAction({ chat_id: 1, action: "typing" });
    expect(sleep).toHaveBeenCalledExactlyOnceWith(10_000);

    sleep.mockClear();
    const tooLong = waits(11);
    await expect(createTelegram({ token: TOKEN }, tooLong, sleep).sendChatAction({ chat_id: 1, action: "typing" })).rejects.toMatchObject({ code: 429 });
    expect(sleep).not.toHaveBeenCalled();
    expect(tooLong).toHaveBeenCalledTimes(1);
  });

  it("tries only once more, also when the second answer is a 429 too", async () => {
    const fetchFn = answer({ ok: false, error_code: 429, description: "Too Many Requests: retry after 1", parameters: { retry_after: 1 } }, 429);
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    await expect(createTelegram({ token: TOKEN }, fetchFn, sleep).sendMessage({ chat_id: 1, text: "x" })).rejects.toMatchObject({ code: 429 });

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it("gives every request a timeout signal", async () => {
    const fetchFn = ok();

    await createTelegram({ token: TOKEN }, fetchFn).sendChatAction({ chat_id: 1, action: "typing" });

    expect(firstCall(fetchFn)[1].signal).toBeInstanceOf(AbortSignal);
  });

  it("sends well-formed strings: a lone surrogate (an emoji cut in the middle) becomes the replacement character", async () => {
    const fetchFn = ok({ message_id: 1 });

    await createTelegram({ token: TOKEN }, fetchFn).sendMessage({
      chat_id: 1,
      text: "ab\ud83d",
      reply_markup: { inline_keyboard: [[{ text: "\ude00x", callback_data: "menu" }]] },
    });

    expect(JSON.parse(firstCall(fetchFn)[1].body as string)).toEqual({
      chat_id: 1,
      text: "ab�",
      reply_markup: { inline_keyboard: [[{ text: "�x", callback_data: "menu" }]] },
    });
  });

  it("sends the keyboards of a reply: a contact button and the removal of the keyboard", async () => {
    const fetchFn = ok({ message_id: 1 });
    const client = createTelegram({ token: TOKEN }, fetchFn);
    const contact = { keyboard: [[{ text: "Sdílet", request_contact: true as const }]], resize_keyboard: true, one_time_keyboard: true };

    await client.sendMessage({ chat_id: 1, text: "a", reply_markup: contact });
    await client.sendMessage({ chat_id: 1, text: "b", reply_markup: { remove_keyboard: true } });

    expect(fetchFn.mock.calls.map((call) => JSON.parse((call as unknown as Call)[1].body as string).reply_markup)).toEqual([contact, { remove_keyboard: true }]);
  });

  describe("a photo that is uploaded", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const params = {
      chat_id: 1001,
      photo: png,
      caption: "Rezervace R-4821 \ud83d",
      reply_markup: { inline_keyboard: [[{ text: "Zrušit", callback_data: "cancel:x" }]] },
    };

    it("goes as multipart/form-data: every parameter a field, the keyboard as JSON, the file as qr.png, and no content-type header of our own", async () => {
      const fetchFn = ok({ message_id: 5 });

      const sent = await createTelegram({ token: TOKEN }, fetchFn).sendPhoto(params);

      expect(sent).toEqual({ message_id: 5 });
      const [url, init] = firstCall(fetchFn);
      expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendPhoto`);
      expect(new Headers(init.headers).has("content-type")).toBe(false);
      const form = init.body as FormData;
      expect(form).toBeInstanceOf(FormData);
      expect([...form.keys()].sort()).toEqual(["caption", "chat_id", "photo", "reply_markup"]);
      expect(form.get("chat_id")).toBe("1001");
      expect(form.get("caption")).toBe("Rezervace R-4821 �");
      expect(JSON.parse(form.get("reply_markup") as string)).toEqual(params.reply_markup);
      const file = form.get("photo") as File;
      expect([file.name, file.type]).toEqual(["qr.png", "image/png"]);
      expect(new Uint8Array(await file.arrayBuffer())).toEqual(png);
    });

    it("leaves out a parameter that is not there", async () => {
      const fetchFn = ok({ message_id: 5 });

      await createTelegram({ token: TOKEN }, fetchFn).sendPhoto({ chat_id: 1, photo: png });

      expect([...(firstCall(fetchFn)[1].body as FormData).keys()].sort()).toEqual(["chat_id", "photo"]);
    });

    it("is sent whole again after a 429", async () => {
      const bodies: FormData[] = [];
      const fetchFn = vi.fn(async (_url: unknown, init?: RequestInit) => {
        bodies.push(init?.body as FormData);
        return bodies.length === 1
          ? Response.json({ ok: false, error_code: 429, description: "Too Many Requests: retry after 1", parameters: { retry_after: 1 } }, { status: 429 })
          : Response.json({ ok: true, result: { message_id: 6 } });
      });

      const sent = await createTelegram({ token: TOKEN }, fetchFn, async () => {}).sendPhoto(params);

      expect(sent).toEqual({ message_id: 6 });
      expect(bodies).toHaveLength(2);
      for (const form of bodies) expect(new Uint8Array(await (form.get("photo") as File).arrayBuffer())).toEqual(png);
    });

    it("rejects with the Bot API's own error, and never with the token", async () => {
      const echo = answer({ ok: false, error_code: 400, description: `Bad Request: IMAGE_PROCESS_FAILED bot${TOKEN}` }, 400);

      const error = (await createTelegram({ token: TOKEN }, echo)
        .sendPhoto(params)
        .catch((e: unknown) => e)) as TelegramError;

      expect(error).toMatchObject({ name: "TelegramError", method: "sendPhoto", code: 400 });
      expect(error.description).toBe("Bad Request: IMAGE_PROCESS_FAILED bot<token>");
    });
  });

  it("never puts the token in an error: not for a network error that names the URL, not for a description that does", async () => {
    const down = vi.fn(async (url: unknown) => {
      throw new TypeError(`fetch failed: ${String(url)}`);
    });
    const echo = answer({ ok: false, error_code: 401, description: `Unauthorized: bot${TOKEN}` }, 401);

    for (const fetchFn of [down, echo]) {
      const error = (await createTelegram({ token: TOKEN }, fetchFn)
        .sendMessage({ chat_id: 1, text: "x" })
        .catch((e: unknown) => e)) as TelegramError;
      expect(JSON.stringify([error.message, error.description, error.method, error.stack])).not.toContain("SECRET-token_value");
      expect(error.cause).toBeUndefined();
    }
  });
});
