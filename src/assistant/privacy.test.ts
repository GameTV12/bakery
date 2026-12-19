import { describe, expect, it } from "vitest";
import { maskPersonalData } from "./privacy";

describe("maskPersonalData: phone numbers", () => {
  it.each([
    ["777 123 456", "[phone]"],
    ["+420777123456", "[phone]"],
    ["+420 777 123 456", "[phone]"],
    ["00420 777-123-456", "[phone]"],
    ["0912 345 678", "[phone]"],
    ["+380 (50) 123-45-67", "[phone]"],
    ["777.123.456", "[phone]"],
    ["777/123/456", "[phone]"],
    ["zavolejte 777 123 456, prosím", "zavolejte [phone], prosím"],
    ["tel. +420 777 123 456 a chci rohlík", "tel. [phone] a chci rohlík"],
    ["777 - 123 - 456", "[phone]"],
    ["777–123–456", "[phone]"],
    ["777 (123) 456", "[phone]"],
    ["+421 912 345 678", "[phone]"],
    ["+380501234567", "[phone]"],
    ["+84 912 345 678", "[phone]"],
    ["0084 912 345 678", "[phone]"],
    ["+7 912 345 67 89", "[phone]"],
    ["007 912 345 6789", "[phone]"],
    ["+49 151 1234 5678", "[phone]"],
    ["+44 20 7946 0958", "[phone]"],
    ["8 912 345 67 89", "[phone]"],
    ["8(912)345-67-89", "[phone]"],
    ["0912345678", "[phone]"],
    ["7771234567", "[phone]"],
    ["777123456789", "[phone]"],
    ["777\u2009123\u2009456", "[phone]"],
    ["777\u202f123\u202f456", "[phone]"],
    ["777\u00a0123\u00a0456", "[phone]"],
    ["777—123—456", "[phone]"],
    ["777 — 123 — 456", "[phone]"],
    ["777_123_456", "[phone]"],
    ["７７７１２３４５６", "[phone]"],
    ["７７７ １２３ ４５６", "[phone]"],
    ["+420 ７７７ １２３ ４５６", "[phone]"],
    ["24.12.2026 777 123 456", "24.12.2026 [phone]"],
    ["9:30 777 123 456", "9:30 [phone]"],
  ])("masks %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it.each([
    ["777123456 10 housek", "[phone] 10 housek"],
    ["+420 777 123 456 10 housek", "[phone] 10 housek"],
    ["+420777123456 2 rohlíky", "[phone] 2 rohlíky"],
    ["0912 345 678 5 rohlíků", "[phone] 5 rohlíků"],
    ["+380 (50) 123-45-67 3 koláče", "[phone] 3 koláče"],
    ["8 912 345 67 89 20 housek", "[phone] 20 housek"],
    ["+7 912 345 67 89 4 rohlíky", "[phone] 4 rohlíky"],
  ])("keeps the quantity that follows a number: %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it.each([
    "500 koláčů",
    "10 rohlíků a 20 housek",
    "5. 12. 2026",
    "05.12.2026",
    "chci 2 rohlíky za 4,50 Kč",
    "cena 1 250 Kč",
    "12345678 kusů",
    "1 2 3 4 5 6 7 8",
    "123 456 78",
    "+420 777",
    "v 14:30",
    "dort na 24.12.2026 10:00",
    "dort na 24. 12. 2026 10:00",
    "24.12.2026 v 9:30",
    "1.1.2027 14:00 a 2 rohlíky",
    "na 5.12.2026 10:00 chci 10 housek",
  ])("leaves %j alone", (text) => {
    expect(maskPersonalData(text)).toBe(text);
  });
});

describe("maskPersonalData: e-mail addresses", () => {
  it.each([
    ["jana@example.com", "[e-mail]"],
    ["pište na jana.novakova+pecivo@seznam.cz, děkuji", "pište na [e-mail], děkuji"],
    ["777123456@example.com", "[e-mail]"],
    ["Дмитрий@почта.рф", "[e-mail]"],
  ])("masks %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it("takes linear time on a long run of address characters", () => {
    const started = performance.now();
    expect(maskPersonalData("a".repeat(200_000))).toBe("a".repeat(200_000));
    expect(maskPersonalData(`${"a.".repeat(100_000)}@`)).toBe(`${"a.".repeat(100_000)}@`);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("leaves an at sign without an address", () => {
    expect(maskPersonalData("sleva @ pondělí")).toBe("sleva @ pondělí");
  });
});

describe("maskPersonalData: a name after an introduction", () => {
  it.each([
    ["Jmenuji se Jana Nováková, chci rohlík", "Jmenuji se [name], chci rohlík"],
    ["jmenuju se jana", "jmenuju se [name]"],
    ["Moje jméno je Petr Svoboda", "Moje jméno je [name]"],
    ["mé jméno je Eva", "mé jméno je [name]"],
    ["Rezervace na jméno Novák", "Rezervace na jméno [name]"],
    ["Volám sa Martin Kováč", "Volám sa [name]"],
    ["moje meno je Zuzana", "moje meno je [name]"],
    ["na meno Horváth", "na meno [name]"],
    ["My name is John Smith and I want a croissant", "My name is [name] and I want a croissant"],
    ["MY NAME IS JOHN", "MY NAME IS [name]"],
    ["Меня зовут Анна Иванова", "Меня зовут [name]"],
    ["моё имя Анна", "моё имя [name]"],
    ["мое имя Анна", "мое имя [name]"],
    ["на имя Петрова", "на имя [name]"],
    ["Мене звати Олена Коваленко", "Мене звати [name]"],
    ["моє ім'я Олена", "моє ім'я [name]"],
    ["моє ім’я Олена", "моє ім’я [name]"],
    ["моє імʼя Олена", "моє імʼя [name]"],
    ["на ім'я Іван", "на ім'я [name]"],
    ["Tên tôi là Nguyễn Văn An", "Tên tôi là [name]"],
    ["Tôi tên là Lan", "Tôi tên là [name]"],
    ["jmenuji se: Jana", "jmenuji se: [name]"],
    ["jmenuji se - Jana Nováková", "jmenuji se - [name]"],
    ["My name is – John Smith", "My name is – [name]"],
    ["Já se jmenuji Jana Nováková", "Já se jmenuji [name]"],
    ["se jmenuju Petr", "se jmenuju [name]"],
    ["Ja sa volám Martin Kováč", "Ja sa volám [name]"],
    ["My name's John Smith", "My name's [name]"],
    ["my name’s John", "my name’s [name]"],
    ["Мене звуть Олена Коваленко", "Мене звуть [name]"],
    ["Tên em là Lan", "Tên em là [name]"],
    ["Em tên là Lan Anh", "Em tên là [name]"],
    ["Tên mình là Hoa", "Tên mình là [name]"],
    ["Mình tên là Hoa", "Mình tên là [name]"],
  ])("masks %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it("masks the first two words in any case and the next ones only while they are capitalised", () => {
    expect(maskPersonalData("jmenuji se jana nováková")).toBe("jmenuji se [name]");
    expect(maskPersonalData("jmenuji se jana nováková dvořáková")).toBe("jmenuji se [name] dvořáková");
    expect(maskPersonalData("jmenuji se Jana Marie Anna Nováková Dvořáková")).toBe("jmenuji se [name] Dvořáková");
  });

  it.each([
    ["jmenuji se jana nováková a chci rohlík", "jmenuji se [name] a chci rohlík"],
    ["jmenuju se jana a chci rohlík", "jmenuju se [name] a chci rohlík"],
    ["jmenuji se Jana a chci rohlík", "jmenuji se [name] a chci rohlík"],
    ["jmenuji se Jana chci rohlík", "jmenuji se [name] chci rohlík"],
    ["jmenuji se Jana i housku", "jmenuji se [name] i housku"],
    ["jmenuji se Jana prosím rohlík", "jmenuji se [name] prosím rohlík"],
    ["my name is john and i want a croissant", "my name is [name] and i want a croissant"],
    ["my name is john would like a croissant", "my name is [name] would like a croissant"],
    ["меня зовут анна хочу булку", "меня зовут [name] хочу булку"],
    ["мене звати олена хочу булочку", "мене звати [name] хочу булочку"],
    ["tên tôi là lan muốn bánh mì", "tên tôi là [name] muốn bánh mì"],
  ])("does not mask a word that starts the rest of the sentence: %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it("leaves a Product after a bare 'tên là' alone", () => {
    expect(maskPersonalData("bánh tên là Vánočka")).toBe("bánh tên là Vánočka");
  });

  it.each([
    ["jmenuji se Jana, na jméno Petr", "jmenuji se [name], na jméno [name]"],
    ["jmenuji se Jana na jméno Petr", "jmenuji se [name] na jméno [name]"],
    ["Jmenuji se Jana Nováková, moje jméno je Eva Dvořáková, my name is Anna", "Jmenuji se [name], moje jméno je [name], my name is [name]"],
  ])("masks two introductions that stand close together in one call: %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it("does not mask words that only look like an introduction", () => {
    expect(maskPersonalData("chci rohlík na jménech")).toBe("chci rohlík na jménech");
    expect(maskPersonalData("anyname is nice")).toBe("anyname is nice");
  });
});

describe("maskPersonalData: a name after a title", () => {
  it.each([
    ["pro paní Novákovou 5 rohlíků", "pro paní [name] 5 rohlíků"],
    ["rezervace pro pana Nováka", "rezervace pro pana [name]"],
    ["Pan Svoboda chce 3 koláče", "Pan [name] chce 3 koláče"],
    ["pro slečnu Dvořákovou", "pro slečnu [name]"],
    ["Slečna Eva Marková přijde ve tři", "Slečna [name] přijde ve tři"],
    ["pro paní Jana Novotná-Svobodová, 5 rohlíků", "pro paní [name], 5 rohlíků"],
    ["paní NOVÁKOVÁ", "paní [name]"],
    ["PANÍ Nováková", "PANÍ [name]"],
    ["pro pani Novakovou", "pro pani [name]"],
    ["panu Novákovi", "panu [name]"],
    ["s panem Novákem", "s panem [name]"],
    ["pane Nováku, 5 rohlíků", "pane [name], 5 rohlíků"],
    ["pán Novák", "pán [name]"],
    ["od pána Nováka", "od pána [name]"],
    ["pánovi Novákovi", "pánovi [name]"],
    ["slečny Novákové", "slečny [name]"],
    ["slečně Novákové", "slečně [name]"],
    ["se slečnou Novákovou", "se slečnou [name]"],
    ["pro pana Novák a paní Svobodová", "pro pana [name] a paní [name]"],
  ])("masks %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it("masks one to three capitalised words after the title and no more", () => {
    expect(maskPersonalData("pan Jan Karel Novák Starý")).toBe("pan [name] Starý");
  });

  it.each([
    "paní chce 5 rohlíků",
    "pan chce rohlík",
    "pro paní z vedlejšího domu",
    "panini s mozzarellou",
    "Panini Caprese",
    "pani",
    "paní",
    "Špagety panini 3 ks",
  ])("leaves %j alone", (text) => {
    expect(maskPersonalData(text)).toBe(text);
  });

  it("is idempotent", () => {
    const once = maskPersonalData("pro paní Novákovou, 5 rohlíků");
    expect(once).toBe("pro paní [name], 5 rohlíků");
    expect(maskPersonalData(once)).toBe(once);
  });
});

describe("maskPersonalData: a capitalised name after a short introduction", () => {
  it.each([
    ["Jsem Jana Nováková, telefon 777 123 456. Chci 3 rohlíky.", "Jsem [name], telefon [phone]. Chci 3 rohlíky."],
    ["Já jsem Petr Novák.", "Já jsem [name]."],
    ["Som Jana Nováková", "Som [name]"],
    ["Ja som Martin Kováč", "Ja som [name]"],
    ["Tady Nováková", "Tady [name]"],
    ["I'm John Smith", "I'm [name]"],
    ["I’m John Smith", "I’m [name]"],
    ["I am John", "I am [name]"],
    ["This is Anna", "This is [name]"],
    ["Я Анна Петрова", "Я [name]"],
    ["Это Анна", "Это [name]"],
    ["Це Ганна Шевченко", "Це [name]"],
    ["Tôi là Lan", "Tôi là [name]"],
    ["Em là Lan Anh", "Em là [name]"],
    ["Mình là Hoa", "Mình là [name]"],
    ["JSEM JANA NOVÁKOVÁ", "JSEM [name]"],
    ["i am John", "i am [name]"],
    ["Jsem Ukrajinka", "Jsem [name]"],
    ["Jsem Jan Karel Novák Starý", "Jsem [name] Starý"],
    ["Dobrý den, jsem Jana, chci rohlík", "Dobrý den, jsem [name], chci rohlík"],
  ])("masks %j", (text, masked) => {
    expect(maskPersonalData(text)).toBe(masked);
  });

  it.each([
    "jsem rád",
    "Jsem z Prahy",
    "I'm hungry",
    "я хочу хлеб",
    "Tady je chleba",
    "Jsem",
    "Som hladný",
    "this is great",
    "это хлеб",
    "це хліб",
    "tôi là người Việt",
    "Já jsem rád, že tady máte rohlíky",
    "Prosím rohlík, jsem [name]",
  ])("leaves %j alone", (text) => {
    expect(maskPersonalData(text)).toBe(text);
  });

  it("does not take a word from the middle of another word", () => {
    expect(maskPersonalData("Kdosi Jana")).toBe("Kdosi Jana");
    expect(maskPersonalData("Neboli Jana")).toBe("Neboli Jana");
    expect(maskPersonalData("Ahoj Jana")).toBe("Ahoj Jana");
  });

  it("masks the introductions of today as before", () => {
    expect(maskPersonalData("My name is john smith")).toBe("My name is [name]");
    expect(maskPersonalData("Меня зовут анна петрова")).toBe("Меня зовут [name]");
    expect(maskPersonalData("jmenuji se jana nováková, jsem Eva")).toBe("jmenuji se [name], jsem [name]");
  });

  it("is idempotent", () => {
    const once = maskPersonalData("Jsem Jana Nováková, telefon 777 123 456. Chci 3 rohlíky.");
    expect(maskPersonalData(once)).toBe(once);
  });
});

describe("maskPersonalData: everything together", () => {
  it("masks a message with a name, a phone and an e-mail", () => {
    expect(maskPersonalData("Jmenuji se Jana Nováková, tel. +420 777 123 456, jana@example.com, chci 2 rohlíky")).toBe(
      "Jmenuji se [name], tel. [phone], [e-mail], chci 2 rohlíky",
    );
  });

  it.each([
    "Jmenuji se Jana Nováková, tel. +420 777 123 456, jana@example.com, chci 2 rohlíky",
    "моє ім'я Олена, +380 (50) 123-45-67",
    "chci 500 koláčů",
    "jmenuji se Jana na jméno Petr 777123456 10 housek",
    "my name's John Smith, +7 912 345 67 89",
    "",
  ])("is idempotent on %j", (text) => {
    const once = maskPersonalData(text);
    expect(maskPersonalData(once)).toBe(once);
  });
});
