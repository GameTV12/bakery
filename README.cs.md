[English](README.md)

# Bakery8

Bakery8 je fiktivní pražská pekárna s prodejem s sebou. Zákazníci si rezervují pečivo na webu nebo po telefonu a každá rezervace se zařadí do některé várky, takže se plán pečení na každý den sestavuje sám. Je to demo: nic z toho není skutečný podnik. Nezadávejte skutečné údaje.

Pojmy (rezervace, várka, uzávěrka, host...) vysvětluje [slovníček](GLOSSARY.md). Ten a ostatní dokumenty v repozitáři jsou anglicky.

## Pro hodnotitele

- **Živý web:** https://bakery8.vercel.app. Obsluha se přihlašuje na [bakery8.vercel.app/staff/prihlaseni](https://bakery8.vercel.app/staff/prihlaseni).
- **Dva účty.** Jsou veřejné záměrně, protože jde o testovací web.
  - **Obsluha (majitel):** e-mail `majitel@bakery8.test`, heslo `bakery8-demo`. Vidí všechny obrazovky obsluhy.
  - **Pekař:** e-mail `pekar@bakery8.test`, heslo `bakery8-demo`. Vidí jen plán pečení a jeho tiskový pohled.
- **Platba předem:** QR Platbou. Její bankovní účet je fiktivní, takže nikdy neposílejte peníze: v demu banku zastupuje obsluha. Platba kartou je hotová, ale vypnutá ([proč](#co-je-vypnuté-a-proč)).
- **Noční reset.** Demo se každou noc vrací do výchozího stavu, zhruba ve 3:00 pražského času (Vercel Cron, `0 2 * * *` UTC; na tarifu Hobby může přijít v kteroukoli minutu té hodiny). Cokoli změníte, druhý den zmizí, a nic, co uděláte, nepokazí demo dalšímu hodnotiteli.

### Prohlídka na 10 minut

1. **Nabídka v pěti jazycích.** V záhlaví přepněte jazyk: čeština, angličtina, vietnamština, ukrajinština a ruština.
2. **AI asistent.** Otevřete „AI asistent“ v záhlaví. „chleba“ dá čtyři chleby; „2 rohlíky a koláč s mákem“ dá karty a „+“ na kartě ji přidá do košíku. Mikrofon je pro hlasové zadání a slyší jazyk rozhraní.
3. **Rezervujte jako host.** Přidejte pár výrobků a otevřete „Košík“. Košík vybere nejbližší čas, kdy je hotové všechno, a řekne, který výrobek ho určuje. Vyplňte jméno a libovolné platné české telefonní číslo, třeba 777 123 456, a stiskněte „Rezervovat“. Dostanete kód k vyzvednutí jako QR kód i jako krátký kód a odkaz pro zrušení.
4. **Zaplaťte předem.** Na stránce rezervace rozbalte „Zaplatit předem převodem (QR Platba)“. Bankovní účet v ní je fiktivní: nikdy neposílejte peníze. Platbu nasimuluje obsluha v kroku 6.
5. **Překročte limit.** Rezervujte za více než 500 Kč nebo víc než 10 kusů jednoho výrobku: rezervace čeká na zavolání. Nad 2 500 Kč vás stránka požádá, abyste zavolali.
6. **Obsluha, přihlášená jako majitel** na `/staff/prihlaseni`:
   - **Rezervace:** karty mají barvu podle stavu a jiný den ukáže výběr data s tlačítkem „Zobrazit“. Čekající rezervaci potvrďte tlačítkem „Potvrdit“. U vaší rezervace z kroku 3 tlačítko „Simulovat příchozí platbu“ zastoupí banku zákazníka a označí rezervaci jako zaplacenou převodem.
   - **Výdej:** najděte rezervaci podle kódu, nebo naskenujte její QR kód telefonem.
   - **Balení:** co ještě zbývá připravit, podle hodiny vyzvednutí.
   - **Plán pečení:** dnešní várka rohlíků ve 14:30 je 60 + 8 = 68, příklad z [ADR 0001](docs/adr/0001-bake-in-runs.md).
   - **Telefon:** hledání v „Přidat z menu“ a asistent, který obsluha používá během hovoru.
   - **Nastavení:** přidejte nový výrobek („Výrobky“) s vlastní fotkou („Nahrát vlastní“) a dejte mu recept pomocí „+“ a „−“.
7. **Zrušte zaplacenou rezervaci** jejím odkazem. Pokud její stránka slíbila vrácení peněz, přehled **Rezervace** vyzve obsluhu, aby je poslala zpět převodem, a „Peníze vráceny převodem“ to zaznamená.

### Co je zapnuté

Na živém webu k 20. prosinci 2026:

- AI asistent ve Vercel AI Gateway (`openai/gpt-4.1-mini`);
- hlasové zadání (Deepgram);
- QR Platba se simulovaným výpisem z banky;
- kontrola proti robotům Turnstile;
- pět jazyků;
- všechny obrazovky obsluhy a účet pekaře;
- noční reset.

### Co je vypnuté a proč

- **Platby kartou (Stripe).** Jsou hotové a otestované proti náhražce Stripe, ale na živém webu vypnuté, protože jsou tu nadbytečné: platbu předem už pokrývá QR Platba a QR kód nic nestojí, kdežto každá platba kartou by pekárnu stála poplatek. Kód i jeho testy zůstávají. Se dvěma klíči Stripe, jejichž založením provede [scripts/setup.sh](scripts/setup.sh), se platba kartou objeví a fungují [testovací karty](#testovací-karty-stripe), třeba 4242 4242 4242 4242.
- **Přihlášení přes Google.** Kód je hotový a otestovaný proti náhražkám, ale na živém webu je záměrně vypnutý. Hodnotitelé by se přihlašovali skutečnými účty Google v demu, které žádá, abyste nezadávali skutečné údaje, a noční reset účty nemaže. Nový účet by navíc skoro nic nezměnil: dokud nemá vyzvednutou rezervaci, má stejný limit 500 Kč jako host. Založením klienta OAuth, který přihlášení zapne, provede [scripts/setup.sh](scripts/setup.sh). Bez klíčů web nenabízí žádné přihlášení: `src/components/customer-sign-in.tsx` nevykreslí nic, když není žádný poskytovatel.
- **Telegram:** bot, Mini App a přihlášení přes Telegram. Byly postavené a otestované proti náhražkám a před odevzdáním byly odstraněny, protože hodnotitel by si k vyzkoušení musel založit vlastního bota přes BotFather. Důvody jsou v [ADR 0003](docs/adr/0003-drop-the-telegram-channel.md) a [commit fcbe214](https://github.com/GameTV12/bakery/commit/fcbe214) je poslední verze s Telegramem.
- **WhatsApp, Bolt a foodora a skutečný výpis z banky** jsou další kroky: viz [Další kroky](#další-kroky).

### Limity

- **Služby zdarma.** Měsíční kredit zdarma ve Vercel AI Gateway: když dojde, chat to řekne a nabídka i košík fungují dál. Kredit Deepgramu při registraci. Neon zdarma, který se uspává, takže první požadavek po delší pauze může trvat několik sekund. Vercel Hobby.
- **Na jednu IP adresu:** 30 zpráv asistentovi za 10 minut, 5 hlasových nahrávek za minutu, 10 pokusů o rezervaci za hodinu a 20 přihlášení obsluhy za 15 minut (`src/lib/rate-limit.ts`).
- **Limity důvěry:** bez placení si host nebo nový zákazník rezervuje do 500 Kč a do 10 kusů od výrobku, stálý zákazník do 1 000 Kč a kdo platí předem, do 2 500 Kč. Nad limit pekárna zavolá ([proč](#důvěra-patří-ověřené-identitě)).

## Lokální spuštění bez klíčů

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

S `BAKERY_FAKES=1` je každá externí služba nahrazená. Asistent jen porovnává slova a odpovídá česky, diktování pokaždé uslyší stejnou větu, platba kartou hned projde a kontrola proti robotům vždy uspěje. Databáze, dostupnost, limity a plán pečení jsou skutečné. Seed vytvoří rezervace kolem okamžiku spuštění (ručně psaný příběh a vygenerované, 6 až 12 na každý den od 7 dní zpět do 13 dní dopředu, některé zaplacené QR Platbou); dalším spuštěním se posunou na dnešek.

## Testovací karty Stripe

Na živém webu jsou platby kartou vypnuté ([proč](#co-je-vypnuté-a-proč)). S `BAKERY_FAKES=1` náhražka zaplatí hned a formulář pro kartu vůbec neukáže. Se `STRIPE_SECRET_KEY` a `STRIPE_WEBHOOK_SECRET` ze sandboxu Stripe ([jak](docs/features.md#card-prepayment)) běží platby v testovacím režimu Stripe, kde se nikomu nic nestrhne. Zadejte libovolné budoucí datum platnosti a libovolný CVC.

| Karta | Co se stane |
| --- | --- |
| 4242 4242 4242 4242 | Platba projde |
| 4000 0020 3000 0002 | Platba projde (česká Visa) |
| 4000 0000 0000 9995 | Karta je zamítnuta |
| 4000 0025 0000 3155 | Vyžádá si 3-D Secure |
| 4000 0000 0000 7726 | Vrácení peněz nejdřív čeká, pak projde |
| 4000 0000 0000 5126 | Vrácení peněz později selže a obsluha je vrátí ručně |

## Co to umí

- **Web** (především pro mobil; česky, anglicky, vietnamsky, ukrajinsky, rusky): nabídka, stránka košíku (`/kosik`), která ví, kdy je všechno hotové, rezervace bez účtu, kód k vyzvednutí, zrušení, platba předem, přihlášení přes Google, je-li nastavené, hlasové zadání.
- **Obsluha** (česky): přehled rezervací, zadávání po telefonu se stejným asistentem, výdej podle QR kódu, seznam k balení, plán pečení s tiskem, přehled na 14 dní, recepty s nákupním seznamem na příští dny, co zákazníci hledali, ale nepečeme, využití AI s odhadem ceny a nastavení pro majitele (katalog s vlastními fotkami pekárny, standardní rozvrh, kusy na pult, limity).
- **Pekař** (česky): plán pečení a jeho tiskový pohled, nic jiného.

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

Status stálého zákazníka je vázaný na účet Google nebo na telefonní číslo, které po hovoru zadala obsluha, nikdy na číslo napsané na webu. Jinak by kdokoli mohl napsat číslo stálého zákazníka a získat jeho limity, nebo mu nevyzvednutými rezervacemi pokazit pověst. Viz [ADR 0002](docs/adr/0002-trust-belongs-to-verified-identities.md) a [ADR 0003](docs/adr/0003-drop-the-telegram-channel.md), proč Telegram už mezi identitami není.

### Jak funguje AI asistent

```mermaid
flowchart LR
  web["Web"] --> engine
  staff["Obsluha u telefonu"] --> engine
  whatsapp["WhatsApp (další krok)"] -.-> engine
  engine["Jeden engine asistenta"] -->|"karty, které přidá člověk tlačítkem +"| core["Jádro: rezervace a plán pečení"]
  style whatsapp stroke-dasharray: 5 5
```

Všem kanálům slouží jeden engine. Kanál jeho odpověď jen vykreslí: na webu a u obsluhy jako karty. Nabídka a košík vedou k jádru i bez asistenta, takže rezervovat lze i tehdy, když AI nefunguje.

- **Model jen vykládá.** Dostane celý katalog (42 výrobků, vektorové vyhledávání tedy není potřeba) s vyhledávacími slovy v pěti jazycích, stav konverzace a zprávu. Vrátí plochou strukturu: co zákazník chce, které výrobky by to mohly být a kolik kusů.
- **Rozhoduje kód.** Engine vyřadí neznámé a nedostupné výrobky, omezí množství, vybere karty a pamatuje si, co zákazník odmítl. Po třech neúspěšných pokusech položí otázku s tlačítky.
- **Nikdo nerezervuje omylem.** Asistent nemá jak zapsat do košíku: to umí jen stisk „+“. Prompt injection může v nejhorším ukázat špatné karty.
- **Soukromí.** Engine nemá vstup pro jméno ani telefon. Telefonní čísla, e-maily a jména, kterými se člověk v chatu představí, se před odesláním modelu zakryjí, nakolik to vzory dokážou.
- **Smí selhat.** Když model nefunguje, je pomalý nebo došel kredit, chat to řekne a nabídka i košík fungují dál.

### Nulové náklady

Malá pekárna by to měla mít možnost vyzkoušet zadarmo, a my také.

| Potřeba | Volba | Proč |
| --- | --- | --- |
| Hosting | Vercel Hobby | Pro demo zdarma. Cron tu běží jednou denně a ten běh je noční reset dema. Zamčené várky a nevyzvednuté rezervace se odvozují při čtení dat, nikdy úlohou na pozadí. |
| Databáze | Neon zdarma (Postgres) | Uspává se, když není potřeba. Testy běží na stejném Postgresu v Dockeru. |
| AI | Kredit zdarma ve Vercel AI Gateway | Chce uloženou kartu, ze které se nic nestrhne. Bezplatná úroveň Google Gemini nepřipadá v úvahu: podmínky ji u aplikací používaných z EHP zakazují. Viz [bezplatná LLM API](docs/research/free-llm-apis.md). |
| Řeč | Kredit Deepgramu při registraci | Nova-3 slyší každý jazyk rozhraní zvlášť a slovenštinu českým modelem. Viz [rešerše řeči](docs/research/llm-and-speech-free-tiers.md). |
| Platby kartou | Stripe sandbox, na živém webu vypnutý | Jen testovací režim. Platbu předem už pokrývá QR Platba. Viz [rešerše plateb](docs/research/payments-and-sign-in.md). |
| Převod | QR Platba | QR kód nic nestojí. Výpis z banky se simuluje. |
| Roboti | Cloudflare Turnstile | Zdarma a člověka se většinou na nic neptá. |
| Telefonní čísla | Hovor | Číslo zadá obsluha po hovoru. SMS kód stojí peníze za každou zprávu. |

### Co tím dokázáno není

- **Se skutečným modelem se AI potkává v evaluaci a ručně na živém webu.** Testy používají náhražku modelu. [Golden Set](.scratch/hand-in/golden-set.md) je 49 rozhovorů v šesti jazycích, každý s požadovanými, zakázanými a žádoucími kritérii, která hodnotí kód, bez druhého modelu v roli soudce. `openai/gpt-4.1-mini`, výchozí model, v posledním běhu 19. prosince 2026 splnil 46 z 49 případů: před změnou promptu 22, po ní 45 a 44 a po opravách rozhovorů 46. [docs/ai-eval.md](docs/ai-eval.md) má běhy dvou modelů a známé mezery:
  - „bez masa“ může stále dostat variantu s masem;
  - odpovědi modelu se mezi běhy liší, i při teplotě 0: v posledním běhu neprošly dva případy, které do té doby procházely vždy, a hned poté při zkoušce prošly;
  - neurčité slovo jako „chleba“ dostane jistotu jako jmenovaný výrobek, takže se volné karty dělí, místo aby všechny připadly chlebu;
  - slovenská zpráva bez slovenských písmen může dostat odpověď česky.
- **Deepgram teď běží na živém webu doopravdy**, na kreditu z registrace. Automatické testy dál používají jen náhražky a podepsané nebo nahrané zprávy. Platby kartou a přihlášení přes Google jsou na živém webu vypnuté a otestované jen proti náhražkám.
- **Diktování slyší jazyk rozhraní.** Na skutečném telefonu se čeština, čeština se slovenštinou, ukrajinština i vietnamština přepsaly zhruba správně. České názvy v anglické větě ne: „makový koláč“ se přepsal jako „McAfee Collage“, přestože Deepgram dostává slova z nabídky jako klíčová slova. Napište je, nebo přepněte na české rozhraní.
- **Skener QR kódu** funguje v Chromiu s falešnou kamerou, která QR kód vidí, a na skutečném telefonu s Androidem přečetl kód k vyzvednutí a otevřel rezervaci. Na iPhonu ho nikdo nezkusil.
- **Demo výrobky mají pořád volně dostupné fotky podobného pečiva** s uvedením autora, ne fotky zboží této pekárny. Pexels a Wikimedia Commons jsou uvedené s autorem a licencí na `/zdroje-fotografii`. Majitel teď může nahrát vlastní fotky pekárny a noční reset je odstraní.
- **Překlady nečetl žádný rodilý mluvčí.** Napsala je AI a druhým průchodem je AI zkontrolovala.

## Jak to vznikalo

Postavil to jeden vývojář s Claude Code. Rozhodoval vývojář a to, co se rozhodlo, je v repozitáři.

1. **Tři grilling sessions**, každá skončila specifikací a tickety v `.scratch/`. V každé se Claude vývojáře kolo po kole vyptával, dokud nebyl návrh hotový, podle skillu [grill-with-docs](.claude/skills/grill-with-docs/SKILL.md). Každý ticket je vertikální řez aplikací s akceptačními body a jeho komentáře říkají, co se postavilo a co potřebuje vědět další ticket.
   - `bakery8`, 26. listopadu 2026: [spec.md](.scratch/bakery8/spec.md) a [26 ticketů](.scratch/bakery8/issues). Přepis první session se nezachoval; výsledkem je jediný commit: [c82ea55](https://github.com/GameTV12/bakery/commit/c82ea55d9f11bd8b2e63d9df4e2c9c64fa6271ed).
   - `redesign`, 13. a 14. prosince 2026: [spec.md](.scratch/redesign/spec.md) a [8 ticketů](.scratch/redesign/issues).
   - `hand-in`, skončila 19. prosince 2026: [spec.md](.scratch/hand-in/spec.md) a [13 ticketů](.scratch/hand-in/issues), mezi nimi tento README.
2. **Slovníček**: [GLOSSARY.md](GLOSSARY.md). Jedno slovo pro jednu věc, v kódu, v ticketech i v rozhovoru.
3. **Rozhodnutí**: [ADR 0001, várky](docs/adr/0001-bake-in-runs.md), [ADR 0002, pravidlo důvěry](docs/adr/0002-trust-belongs-to-verified-identities.md) a [ADR 0003, konec Telegramu](docs/adr/0003-drop-the-telegram-channel.md), i s možnostmi, které prohrály.
4. **Rešerše**, se zdroji a s vyznačením, co je fakt a co úsudek:
   - [zákazníci a komunikační aplikace](docs/research/audience-and-messaging.md)
   - [trh s pekárnami a lokalita](docs/research/bakery-market-and-location.md)
   - [integrace a služby](docs/research/integrations-and-services.md)
   - [bezplatné úrovně LLM a řeči](docs/research/llm-and-speech-free-tiers.md)
   - [bezplatná LLM API](docs/research/free-llm-apis.md)
   - [platby a přihlášení](docs/research/payments-and-sign-in.md)
5. **Práce test-first.** Hlavní session přečte ticket, rozhodne o návrhu a napíše zadání; ke každému ticketu nový [subagent coder](.claude/agents/coder.md) napíše nejdřív testy, které selhávají, a pak kód; hlavní session výsledek zkontroluje proti standardům a ticketu a ticket se commitne do `main`. [Pravidla](CLAUDE.md) jsou krátká.
6. **Testy**: [docs/testing.md](docs/testing.md). Vitest na skutečném Postgresu, Playwright na buildu s náhražkami, žádné volání externích služeb kromě Postgresu. [CI](.github/workflows/ci.yml) je spouští všechny při každém pushi.
7. **Golden Set jako evaluace AI.** Majitel schválil jeho 49 případů ([golden-set.md](.scratch/hand-in/golden-set.md)). Běžel před změnou promptu i po každé další změně a [docs/ai-eval.md](docs/ai-eval.md) ukazuje všechny běhy.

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
- **SMS a další upozornění.** Připomínky a změny stavu přes SMS nebo e-mail. Dnes obsluha zavolá, když se stane něco neobvyklého, což nic nestojí a malé pekárně to vyhovuje.
