**Předmět:** Bakery8 – vypracované zadání

Dobrý den,

posílám vypracované zadání: **Bakery8**, ukázkový systém rezervací pro malou pražskou pekárnu s prodejem s sebou. Zákazníci si pečivo rezervují na webu nebo po telefonu a z rezervací se sám skládá plán pečení po várkách.

- **Živé demo:** https://bakery8.vercel.app
- **Repozitář:** https://github.com/GameTV12/bakery
- **Kde začít:** [README.cs.md](https://github.com/GameTV12/bakery/blob/main/README.cs.md). Najdete tam přístupy pro obsluhu i pekaře a desetiminutovou prohlídku.

Co vyzkoušet nejdřív:

1. Napsat AI asistentovi „chleba a 2 rohlíky“, nebo to nadiktovat, a přidat nabídnuté karty do košíku.
2. Zarezervovat si jako host a prohlédnout si platbu předem přes QR Platbu (účet je fiktivní, nic neposílejte).
3. Přihlásit se jako obsluha (`majitel@bakery8.test`, heslo `bakery8-demo`) a projít rezervace, výdej a plán pečení.

Demo se každou noc vrací do výchozího stavu, takže v něm můžete cokoli měnit a nic nerozbijete.

Tři věci jsou hotové a mají testy, ale v demu je nenajdete:

- Platba kartou přes Stripe. Platbu předem už pokrývá QR Platba, takže by tu byla nadbytečná. Kód zůstává v repozitáři.
- Přihlášení přes Google. Demo by tak ukládalo skutečné účty hodnotitelů. Kód také zůstává.
- Telegramový bot. K vyzkoušení by si každý musel založit vlastního bota přes BotFather. Poslední verze s ním je v commitu fcbe214.

Jak návrh vznikal, jaká rozhodnutí padla a co ještě chybí, popisuje README a adresář `docs/`.

Děkuji za čas a zpětnou vazbu uvítám.

S pozdravem
[Jméno a příjmení]
