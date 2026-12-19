[English](README.md)

# Bakery8

Bakery8 je fiktivní pražská pekárna s prodejem s sebou. Zákazníci si rezervují pečivo na webu, v Telegramu nebo po telefonu a každá rezervace se zařadí do některé várky, takže se plán pečení na každý den sestavuje sám. Je to demo: nic z toho není skutečný podnik. Nezadávejte skutečné údaje.

Pojmy (rezervace, várka, uzávěrka, host...) vysvětluje [slovníček](GLOSSARY.md). Ten a ostatní dokumenty v repozitáři jsou anglicky.

## Jak začít

- **Web:** https://bakery8.vercel.app
- **Bot v Telegramu:** zatím není založený. Kód je hotový a otestovaný; jakmile bot vznikne, bude tu odkaz.
- **Obsluha:** [bakery8.vercel.app/staff/prihlaseni](https://bakery8.vercel.app/staff/prihlaseni), e-mail `majitel@bakery8.test`, heslo `bakery8-demo`. Účet je veřejný záměrně, protože jde o testovací web.
- **Pekař:** stejná přihlašovací stránka, e-mail `pekar@bakery8.test`, heslo `bakery8-demo`. Vidí jen plán pečení a jeho tiskový pohled.

### Co běží na webu dnes

Od 13. prosince 2026 běží na webu nejnovější `main` a každý push do `main` se nasadí sám. Web má nabídku v pěti jazycích, rezervace bez účtu s kódem k vyzvednutí, QR Platbu, AI asistenta v chatu (na bezplatném kreditu Gateway), obrazovky obsluhy a účet pekaře. Na webu zatím nejsou, protože jejich klíče nejsou nastavené: telegramový bot a Mini App, přihlášení přes Google nebo Telegram, platba kartou přes Stripe a hlasové zadání. Jsou hotové a otestované ve větvi `main` a lokální náhražky níže je ukážou bez účtu a klíče.

### Lokální spuštění bez klíčů

Potřebujete Node.js 24 a Docker.

1. V kořeni repozitáře vytvořte soubor `.env.local`:

   ```
   DATABASE_URL=postgres://postgres:postgres@localhost:54329/postgres
   BETTER_AUTH_SECRET=local-demo-secret-0123456789abcdef0123456789abcdef
   BAKERY_FAKES=1
   ```

2. Nainstalujte závislosti, spusťte Postgres, vytvořte tabulky, naplňte demo a spusťte aplikaci:

   ```
   npm ci
   npm run test:db
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

3. Otevřete http://localhost:3000.

S `BAKERY_FAKES=1` je každá externí služba nahrazená. Asistent jen porovnává slova a odpovídá česky, diktování pokaždé uslyší stejnou větu, platba kartou hned projde a kontrola proti robotům vždy uspěje. Databáze, dostupnost, limity a plán pečení jsou skutečné. Seed vytvoří asi 30 rezervací kolem okamžiku spuštění; dalším spuštěním se posunou na dnešek.

### Prohlídka na deset minut

1. **Rezervujte jako host.** Přidejte z nabídky pár výrobků do košíku a otevřete „Košík“ v záhlaví (na telefonu v burger menu). Stránka košíku vybere nejbližší čas, kdy je hotové všechno, a řekne, který výrobek ho určuje; den i čas můžete změnit. Vyplňte jméno a telefon (libovolné platné české číslo, třeba 777 123 456) a stiskněte „Rezervovat“. Dostanete kód k vyzvednutí jako QR kód i jako krátký kód a možnost rezervaci zrušit.
2. **Překročte limit.** Rezervujte za více než 500 Kč nebo víc než 10 kusů jednoho výrobku: rezervace čeká na telefonické potvrzení. Nad 2 500 Kč vás stránka požádá, abyste zavolali.
3. **Zeptejte se asistenta.** Na stránce „AI asistent“ (`/asistent`, v záhlaví) napište „2 rohlíky a koláč s mákem“ a na kartách stiskněte „+“.
4. **Zaplaťte předem.** Testovací kartou Stripe (níže), nebo přes „QR Platbu“ na stránce s potvrzením. Bankovní účet je fiktivní a neprojde žádnou kontrolou, platbu proto neodesílejte.
5. **Pracujte jako obsluha.** Přihlaste se na `/staff/prihlaseni`. Rezervaci nad limit potvrďte v **Rezervacích** (ta první se potvrdila hned), najděte ji podle kódu ve **Výdeji**, podívejte se na ni v **Balení** a na její kusy v **Plánu pečení** a v **Přehledu**. V **Telefonu** zadejte rezervaci z hovoru. V **Nastavení** změňte limit nebo várku.

### Testovací karty Stripe

Platby kartou běží jen v testovacím režimu Stripe: nikomu se nic nestrhne. Zadejte libovolné budoucí datum platnosti a libovolný CVC. (Lokální náhražka zaplatí hned a formulář pro kartu vůbec neukáže.)

| Karta | Co se stane |
| --- | --- |
| 4242 4242 4242 4242 | Platba projde |
| 4000 0020 3000 0002 | Platba projde (česká Visa) |
| 4000 0000 0000 9995 | Karta je zamítnuta |
| 4000 0025 0000 3155 | Vyžádá si 3-D Secure |
| 4000 0000 0000 7726 | Vrácení peněz nejdřív čeká, pak projde |
| 4000 0000 0000 5126 | Vrácení peněz později selže a obsluha je vrátí ručně |

## Co to umí

- **Web** (především pro mobil; česky, anglicky, vietnamsky, ukrajinsky, rusky): nabídka, stránka košíku (`/kosik`), která ví, kdy je všechno hotové, rezervace bez účtu, kód k vyzvednutí, zrušení, platba předem, přihlášení přes Google nebo Telegram, diktování.
- **Telegram**: bot s kartami výrobků, jedinou zprávou s košíkem, která se průběžně upravuje, časy vyzvednutí, kódem k vyzvednutí a hlasovými zprávami, a Mini App, která otevře web uvnitř Telegramu.
- **Obsluha** (česky): přehled rezervací, zadávání po telefonu se stejným asistentem, výdej podle QR kódu, seznam k balení, plán pečení s tiskem, přehled na 14 dní, recepty s nákupním seznamem na příští dny, co zákazníci hledali, ale nepečeme, využití AI s odhadem ceny a nastavení pro majitele (katalog, standardní rozvrh, kusy na pult, limity).

Každá funkce podrobně, s omezeními a s postupem, jak připojit její službu: [docs/features.md](docs/features.md).

## Proč

### Problém majitele

Zákazníci si pečivo rezervují po telefonu. Hovory bere jeden člověk, takže ostatní čekají. Rezervace se zapisují ručně a každý den je někdo sečte a rozhodne, kolik péct, včetně prodeje na pultě a přes rozvozové platformy. Telefon i plánování stojí spoustu času.

Jsou to tedy dva úkoly nad stejnými daty: umožnit zákazníkům rezervovat bez telefonu a proměnit rezervace v plán pečení, aniž by je někdo sčítal.

Kolem Jiřího z Poděbrad je zhruba třetina obyvatel cizinců ([rešerše](docs/research/audience-and-messaging.md)) a mnozí z nich nechtějí telefonovat česky. Proto pět jazyků, asistent, který rozumí volnému popisu, a QR kód, se kterým se u pultu nemusí mluvit. Telefonovat lze dál: obsluha hovor zapíše do stejného asistenta.

### Várky místo pečení na každou rezervaci

Pekárna peče po várkách v dané časy. Tři rohlíky na 15:30 a pět na 15:45 nejsou dvě práce: oboje je z várky ve 14:30, která má celkem 60 na pult + 8 rezervovaných = 68 kusů. Rezervace bere z poslední várky před časem vyzvednutí. Do uzávěrky várky se rezervované kusy přičítají ke kusům na pult. Po ní už je těsto hotové, a rezervace proto může brát jen část kusů na pult (ve výchozím nastavení polovinu). Noční směna je várka s časnou uzávěrkou a dort je várka bez kusů na pult s uzávěrkou několik dní předem, takže ani jedno nepotřebuje zvláštní pravidlo.

Možnosti, které jsme zamítli, popisuje [ADR 0001](docs/adr/0001-bake-in-runs.md).

### Důvěra patří ověřené identitě

Rezervace bez placení láká k falešným hromadným rezervacím a každá překážka stojí skutečné zákazníky. Kompromisem je limit: host a nový zákazník si bez placení rezervuje do 500 Kč a do 10 kusů od výrobku, stálý zákazník do 1 000 Kč a kdo platí předem, do 2 500 Kč. Nad limit pekárna zavolá.

Status stálého zákazníka je vázaný na účet Google, účet v Telegramu nebo telefonní číslo, které po hovoru zadala obsluha, nikdy na číslo napsané na webu. Jinak by kdokoli mohl napsat číslo stálého zákazníka a získat jeho limity, nebo mu nevyzvednutými rezervacemi pokazit pověst. Viz [ADR 0002](docs/adr/0002-trust-belongs-to-verified-identities.md).

### Jak funguje AI asistent

```mermaid
flowchart LR
  web["Web a Mini App"] --> engine
  telegram["Bot v Telegramu"] --> engine
  staff["Obsluha u telefonu"] --> engine
  whatsapp["WhatsApp (další krok)"] -.-> engine
  engine["Jeden engine asistenta"] -->|"karty, které přidá člověk tlačítkem +"| core["Jádro: rezervace a plán pečení"]
  style whatsapp stroke-dasharray: 5 5
```

Všem kanálům slouží jeden engine. Kanál jeho odpověď jen vykreslí: na webu a obsluze jako karty, v Telegramu jako zprávy s fotkou. Nabídka a košík vedou k jádru i bez asistenta, takže rezervovat lze i tehdy, když AI nefunguje.

- **Model jen vykládá.** Dostane celý katalog (42 výrobků, vektorové vyhledávání tedy není potřeba) s vyhledávacími slovy v pěti jazycích, stav konverzace a zprávu. Vrátí plochou strukturu: co zákazník chce, které výrobky by to mohly být a kolik kusů.
- **Rozhoduje kód.** Engine vyřadí neznámé a nedostupné výrobky, omezí množství, vybere karty a pamatuje si, co zákazník odmítl. Po třech neúspěšných pokusech položí otázku s tlačítky.
- **Nikdo nerezervuje omylem.** Asistent nemá jak zapsat do košíku: to umí jen stisk „+“. Prompt injection může v nejhorším ukázat špatné karty.
- **Soukromí.** Engine nemá vstup pro jméno ani telefon. Telefonní čísla, e-maily a jména, kterými se člověk v chatu představí, se před odesláním modelu zakryjí, nakolik to vzory dokážou.
- **Smí selhat.** Když model nefunguje, je pomalý nebo došel kredit, chat to řekne a nabídka i košík fungují dál.

### Nulové náklady

Malá pekárna by to měla mít možnost vyzkoušet zadarmo, a my také.

| Potřeba | Volba | Proč |
| --- | --- | --- |
| Hosting | Vercel Hobby | Pro demo zdarma. Cron tu běží jednou denně, proto se zamčené várky a nevyzvednuté rezervace odvozují při čtení dat, nikdy úlohou na pozadí. |
| Databáze | Neon zdarma (Postgres) | Uspává se, když není potřeba. Testy běží na stejném Postgresu v Dockeru. |
| AI | Kredit zdarma ve Vercel AI Gateway | Chce uloženou kartu, ze které se nic nestrhne. Bezplatná úroveň Google Gemini nepřipadá v úvahu: podmínky ji u aplikací používaných z EHP zakazují. Viz [bezplatná LLM API](docs/research/free-llm-apis.md). |
| Řeč | Kredit Deepgramu při registraci | Jeden vícejazyčný model uvádí všechny jazyky. Čeština smíchaná se slovenštinou vyzkoušená není. Viz [rešerše řeči](docs/research/llm-and-speech-free-tiers.md). |
| Platby kartou | Stripe sandbox | Jen testovací režim. Viz [rešerše plateb](docs/research/payments-and-sign-in.md). |
| Převod | QR Platba | QR kód nic nestojí. Výpis z banky se simuluje. |
| Roboti | Cloudflare Turnstile | Zdarma a člověka se většinou na nic neptá. |
| Telefonní čísla | Kontakt z Telegramu, nebo hovor | SMS kód stojí peníze za každou zprávu. |

### Co tím dokázáno není

- **Se skutečným modelem se AI potkává jen v evaluaci.** Všechny testy používají náhražku modelu. [Evaluace](docs/ai-eval.md) poslala 45 dotazů v šesti jazycích třem modelům na bezplatném tarifu Gateway: `gpt-4.1-mini` našel správný výrobek v 96 % případů zhruba za 3 s a zůstává výchozím modelem. Občas ale odpoví „to nepečeme“, aniž by dotaz zapsal do seznamu pro majitele.
- **Stripe, Deepgram, přihlášení přes Google a přes Telegram i bot** jsou otestované proti náhražkám a podepsaným nebo nahraným zprávám, ne proti skutečným službám.
- **Skener QR kódu** funguje v Chromiu s falešnou kamerou, která QR kód vidí. Na skutečném telefonu ho zatím nikdo nezkusil.
- **Fotky výrobků jsou neutrální zástupné obrázky**, také kvůli chybějící kartě.
- **Překlady nečetl žádný rodilý mluvčí.** Napsala je AI a druhým průchodem je AI zkontrolovala.

## Jak to vznikalo

Postavil to jeden vývojář s Claude Code. Rozhodoval vývojář a to, co se rozhodlo, je v repozitáři.

1. **Grilling session** (26. listopadu 2026). Než vznikl první řádek kódu, Claude se vývojáře kolo po kole vyptával na zadání, dokud nebyl návrh hotový, podle skillu [grill-with-docs](.claude/skills/grill-with-docs/SKILL.md). Přepis se nezachoval. Výsledkem je jediný commit: [c82ea55](https://github.com/GameTV12/bakery/commit/c82ea55d9f11bd8b2e63d9df4e2c9c64fa6271ed).
2. **Slovníček**: [GLOSSARY.md](GLOSSARY.md). Jedno slovo pro jednu věc, v kódu, v ticketech i v rozhovoru.
3. **Rozhodnutí**: [ADR 0001, várky](docs/adr/0001-bake-in-runs.md) a [ADR 0002, pravidlo důvěry](docs/adr/0002-trust-belongs-to-verified-identities.md) a [ADR 0003, konec Telegramu](docs/adr/0003-drop-the-telegram-channel.md), i s možnostmi, které prohrály.
4. **Rešerše**, se zdroji a s vyznačením, co je fakt a co úsudek:
   - [zákazníci a komunikační aplikace](docs/research/audience-and-messaging.md)
   - [trh s pekárnami a lokalita](docs/research/bakery-market-and-location.md)
   - [integrace a služby](docs/research/integrations-and-services.md)
   - [bezplatné úrovně LLM a řeči](docs/research/llm-and-speech-free-tiers.md)
   - [bezplatná LLM API](docs/research/free-llm-apis.md)
   - [platby a přihlášení](docs/research/payments-and-sign-in.md)
5. **Specifikace a tickety**: [spec.md](.scratch/bakery8/spec.md) a [26 ticketů](.scratch/bakery8/issues). Každý ticket je svislý řez aplikací s akceptačními body a jeho komentáře říkají, co se postavilo, co zůstává otevřené a co potřebuje vědět další ticket. Tickety 12 a 23 až 26 postavené nejsou.
6. **Kód.** Jeden ticket, jedna nová session: Claude Opus plánuje a kontroluje, [subagent coder](.claude/agents/coder.md) na Claude Sonnet napíše nejdřív testy a pak kód, revize ho porovná se standardy a s ticketem a ticket se commitne do `main`. [Pravidla](CLAUDE.md) jsou krátká.
7. **Testy**: [docs/testing.md](docs/testing.md). Vitest na skutečném Postgresu, Playwright na buildu s náhražkami, žádné volání externích služeb kromě Postgresu. [CI](.github/workflows/ci.yml) je spouští všechny při každém pushi.

## Nastavení pro vývojáře

Chcete-li aplikaci spustit se skutečnými službami, provede vás všemi účty a klíči průvodce [scripts/setup.sh](scripts/setup.sh). Zapíše je do `.env.local`, přeskočí, co už tam je, a na konci ukáže, jak je zkopírovat do Vercelu. Potřebuje bash; na Windows použijte Git Bash, protože `bash` v PowerShellu spustí WSL.

```
bash scripts/setup.sh
```

Na Windows z PowerShellu:

```powershell
& "C:\Program Files\Git\bin\bash.exe" scripts/setup.sh
```

Jak spustit testy, je v [docs/testing.md](docs/testing.md), a podrobnosti ke každé službě v [docs/features.md](docs/features.md). `npm run db:seed` nahradí všechny rezervace a vrátí demo do výchozího stavu v databázi z `.env.local`.

## Další kroky

- **WhatsApp.** V teorii dobrý nápad, protože ho používá většina Čechů ([rešerše](docs/research/audience-and-messaging.md)), ale ne pro zkušební úkol: potřebuje firemní účet Meta, vlastní telefonní číslo a platí se za každou zprávu. Engine své kanály nezná, WhatsApp by tedy byl jen dalším z nich.
- **Bolt a foodora přes Deliverect.** U žádné z nich jsme nenašli veřejné API, které by si malá provozovna zapnula sama ([rešerše](docs/research/integrations-and-services.md)), proto jejich prodej zatím zůstává v kusech na pult. Deliverect je placený prostředník, který by je mohl dodat.
- **Výpisy z Fio banky.** Párování QR plateb už teď bere pohyby z rozhraní `BankFeed`. [Jak připojit Fio API](docs/features.md#plugging-in-a-real-bank-feed-the-fio-api-described-not-built) je popsané krok za krokem.
- **Sklad a napojení na pokladnu.** Prodej na pultě by průběžně snižoval kusy na pult a recepty by z plánu pečení spočítaly suroviny k nákupu.
- **Předpovědi pomocí ML.** Nejdřív potřebují měsíce prodejů. Jednoduchý krok před nimi už je hotový: obsluha každý večer zapíše u každé várky zbytky nebo čas vyprodání a majitel dostane návrh kusů na pult podle posledních čtyř stejných dnů v týdnu, který přijme jedním kliknutím ([jak to funguje](docs/features.md#evening-results-and-suggestions)).
- **SMS a další upozornění.** Připomínky a změny stavu přes SMS, e-mail nebo Telegram. Dnes obsluha zavolá, když se stane něco neobvyklého, což nic nestojí a malé pekárně to vyhovuje.
