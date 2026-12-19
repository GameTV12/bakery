/**
 * The demo data of Bakery8, a fictional bakery in Prague: the catalog (the Czech texts, which are the
 * source: the translations are in demo-translations.ts and the search descriptors in demo-descriptors.ts), the
 * Standard Schedule and the demo Reservations. src/db/seed.ts writes it to the database.
 */

/** ISO weekdays: 1 = Monday ... 7 = Sunday. */
const DAILY = [1, 2, 3, 4, 5, 6, 7];
const MON_SAT = [1, 2, 3, 4, 5, 6];
const FRI_SUN = [5, 6, 7];

export type DemoRun = {
  weekdays: number[];
  /** "HH:mm", Prague wall clock. */
  ovenTime: string;
  /** The Cutoff is this many elapsed hours before the oven time. */
  cutoffHours: number;
  counterStock: number;
};

export type DemoProduct = {
  slug: string;
  name: string;
  description: string;
  /** In haléře, including VAT. */
  priceMinor: number;
  madeToOrder: boolean;
  runs: DemoRun[];
};

export type DemoCategory = { slug: string; name: string; products: DemoProduct[] };

const run = (weekdays: number[], ovenTime: string, cutoffHours: number, counterStock: number): DemoRun => ({
  weekdays,
  ovenTime,
  cutoffHours,
  counterStock,
});

/** A Product that is baked ahead. Prices are given in Kč (decimals allowed). */
const product = (
  slug: string,
  name: string,
  priceKc: number,
  description: string,
  runs: DemoRun[],
): DemoProduct => ({ slug, name, description, priceMinor: Math.round(priceKc * 100), madeToOrder: false, runs });

/** A whole cake, made to order: no Counter Stock and a Cutoff days ahead. */
const cake = (
  slug: string,
  name: string,
  priceKc: number,
  description: string,
  cutoffHours: number,
): DemoProduct => ({
  slug,
  name,
  description,
  priceMinor: Math.round(priceKc * 100),
  madeToOrder: true,
  runs: [run(DAILY, "08:00", cutoffHours, 0)],
});

export const DEMO_CATALOG: DemoCategory[] = [
  {
    slug: "chleby",
    name: "Chleby",
    products: [
      product("zitny-chleb", "Žitný chléb", 79, "Kulatý kynutý bochník na kvásku s kmínem, tmavou křupavou kůrkou a vláčnou střídou.", [
        run(DAILY, "05:00", 13, 24),
        run(MON_SAT, "14:00", 4, 10),
      ]),
      product("psenicno-zitny-chleb", "Pšenično-žitný chléb", 69, "Podlouhlý bochník z pšeničné a žitné mouky s tenkou kůrkou, jemný a vhodný na krájení.", [
        run(DAILY, "05:00", 13, 20),
      ]),
      product("spaldovy-bochnik", "Špaldový bochník", 89, "Menší kulatý bochník z celozrnné špaldové mouky, posypaný slunečnicovými semínky.", [
        run(DAILY, "05:30", 13, 10),
      ]),
      product("selsky-chleb", "Selský chléb", 85, "Velký kulatý chléb s tmavou, silnější kůrkou, pečený na žitném kvásku.", [
        run(DAILY, "04:30", 14, 14),
      ]),
      product("bramborovy-chleb", "Bramborový chléb", 75, "Vláčný podlouhlý bochník s vařenými bramborami a kmínem, dlouho zůstává čerstvý.", [
        run(MON_SAT, "05:00", 13, 12),
      ]),
      product("slunecnicovy-chleb", "Slunečnicový chléb", 82, "Tmavý žitný chléb podlouhlého tvaru plný pražených slunečnicových semínek.", [
        run(DAILY, "05:30", 13, 10),
      ]),
      product("vicezrnny-chleb", "Vícezrnný chléb", 92, "Podlouhlý chléb se lnem, sezamem, slunečnicí a dýňovými semínky, sytý a chutný.", [
        run(DAILY, "05:00", 13, 10),
      ]),
      product("orechovy-chleb", "Ořechový chléb s rozinkami", 99, "Malý kulatý chléb s vlašskými ořechy a rozinkami, k sýrům i k snídani.", [
        run([2, 4, 6], "06:00", 13, 6),
      ]),
    ],
  },
  {
    slug: "pecivo",
    name: "Pečivo",
    products: [
      product("rohlik", "Rohlík", 4.5, "Klasický podlouhlý rohlík ohnutý do půlměsíce, s křupavou kůrkou a měkkou střídou.", [
        run(DAILY, "06:00", 12, 120),
        run(DAILY, "14:30", 2, 60),
      ]),
      product("houska", "Houska", 6, "Kulatá houska s rýhou, se solí a kmínem na vršku, křupavá a voňavá.", [
        run(DAILY, "06:00", 12, 100),
      ]),
      product("kaiserka", "Kaiserka", 7, "Kulatá žemle s pěticípým vzorem na vršku, křupavá zvenku a měkká uvnitř.", [
        run(DAILY, "06:30", 12, 60),
      ]),
      product("zemle", "Žemle", 5, "Podlouhlá bílá žemle s hlubokou rýhou uprostřed, měkká a vhodná na obložení.", [
        run(DAILY, "06:00", 12, 80),
      ]),
      product("bramborova-bulka", "Bramborová bulka", 12, "Měkká kulatá bulka z bramborového těsta s hladkou kůrkou a pomoučeným vrškem, na hamburgery i obložení.", [
        run(DAILY, "07:00", 11, 40),
      ]),
      product("celozrnny-rohlik", "Celozrnný rohlík", 7, "Rohlík z celozrnné mouky posypaný sezamem a lnem, sytý a křupavý.", [
        run(DAILY, "06:00", 12, 50),
      ]),
      product("vicezrnna-bulka", "Vícezrnná bulka", 12, "Kulatá bulka se směsí slunečnice, lnu a sezamu na vršku a s křupavou kůrkou.", [
        run(DAILY, "06:30", 12, 40),
      ]),
      product("bageta", "Bageta", 39, "Dlouhá křupavá bageta s tenkou kůrkou a vzdušnou střídou, na obložení nebo k polévce.", [
        run(DAILY, "06:00", 12, 15),
        run(DAILY, "13:00", 3, 10),
      ]),
      product("banh-mi-bageta", "Bánh mì bageta", 35, "Malá lehká bageta s tenkou křupavou kůrkou a vzdušnou střídou, určená na vietnamské sendviče bánh mì.", [
        run(DAILY, "07:00", 12, 30),
        run(DAILY, "13:00", 3, 20),
      ]),
    ],
  },
  {
    slug: "sladke",
    name: "Sladké pečivo",
    products: [
      product("maslovy-croissant", "Máslový croissant", 39, "Croissant ve tvaru půlměsíce z listového těsta s máslem, zlatavý, vláčný a křupavý.", [
        run(DAILY, "06:30", 12, 40),
        run(DAILY, "13:00", 3, 20),
      ]),
      product("cokoladovy-croissant", "Čokoládový croissant", 45, "Obdélníkový croissant z listového těsta se dvěma tyčinkami hořké čokolády uvnitř.", [
        run(DAILY, "06:30", 12, 30),
      ]),
      product("tvarohovy-kolac", "Tvarohový koláč", 35, "Kulatý kynutý koláč s náplní ze sladkého tvarohu s rozinkami a drobenkou nahoře.", [
        run(DAILY, "07:00", 12, 24),
      ]),
      product("makovy-kolac", "Makový koláč", 35, "Kulatý kynutý koláč s náplní z mletého máku se špetkou skořice a drobenkou nahoře.", [
        run(DAILY, "07:00", 12, 24),
      ]),
      product("povidlovy-kolac", "Povidlový koláč", 35, "Kulatý kynutý koláč plněný švestkovými povidly, posypaný drobenkou a skořicí.", [
        run(DAILY, "07:00", 12, 20),
      ]),
      product("jablecny-zavin", "Jablečný závin", 49, "Dlouhý závin z tenkého těsta plněný jablky, skořicí a rozinkami, posypaný moučkovým cukrem.", [
        run(MON_SAT, "08:00", 10, 12),
      ]),
      product("vanocka", "Vánočka", 129, "Pletené sladké kynuté pečivo s rozinkami a mandlemi, posypané mandlovými lupínky.", [
        run(FRI_SUN, "06:00", 24, 8),
      ]),
      product("skoricovy-snek", "Skořicový šnek", 42, "Spirálovitě stočený šnek z kynutého těsta se skořicovou náplní a cukrovou polevou.", [
        run(DAILY, "07:00", 12, 20),
      ]),
      product("babovka", "Bábovka", 89, "Menší mramorová bábovka ve tvaru věnce s kakaem a vanilkou, posypaná moučkovým cukrem.", [
        run(FRI_SUN, "07:00", 24, 6),
      ]),
      product("vetrnik", "Větrník", 59, "Kulatý odpalovaný dortík plněný karamelovým krémem a šlehačkou, s karamelovou polevou.", [
        run(DAILY, "08:00", 24, 10),
      ]),
    ],
  },
  {
    slug: "slane",
    name: "Slané pečivo",
    products: [
      product("ecpocmak", "Ečpočmak", 59, "Trojúhelníková kynutá buchta plněná mletým hovězím masem, bramborami a cibulí, s dírou uprostřed, kterou uniká pára.", [
        run(DAILY, "11:00", 4, 20),
        run(DAILY, "15:00", 3, 12),
      ]),
      product("pirozky-brambory", "Pirožky s bramborami", 29, "Malé pečené pirožky z kynutého těsta plněné bramborovou kaší a smaženou cibulkou.", [
        run(DAILY, "11:00", 4, 24),
      ]),
      product("pirozky-maso", "Pirožky s masem", 35, "Malé pečené pirožky z kynutého těsta plněné mletým masem a cibulkou.", [
        run(DAILY, "11:00", 4, 24),
      ]),
      product("klobasnik", "Klobásník", 39, "Podlouhlá buchta z kynutého těsta s celou uzenou klobásou uvnitř, potřená vejcem.", [
        run(DAILY, "07:00", 10, 20),
      ]),
      product("sunkovy-zavijak", "Šunkový záviják", 32, "Stočený záviják z listového těsta se šunkou a taveným sýrem.", [
        run(DAILY, "07:00", 10, 24),
      ]),
      product("syrovy-rohlik", "Sýrový rohlík", 14, "Rohlík zapečený s tvrdým sýrem, se sýrovou kůrkou na povrchu.", [
        run(DAILY, "06:30", 12, 40),
      ]),
      product("spenatova-tasticka", "Špenátová taštička", 36, "Čtvercová taštička z listového těsta plněná špenátem, ovčím sýrem a česnekem.", [
        run(DAILY, "07:30", 10, 16),
      ]),
      product("pizza-snek", "Pizza šnek", 38, "Kynutý šnek plněný rajčatovou omáčkou, šunkou, sýrem a oreganem.", [
        run(DAILY, "07:00", 10, 20),
      ]),
      product("kminova-tycinka", "Kmínová tyčinka", 12, "Tenká křupavá tyčinka z listového těsta posypaná kmínem a hrubou solí.", [
        run(DAILY, "06:30", 12, 50),
      ]),
    ],
  },
  {
    slug: "dorty",
    name: "Dorty",
    products: [
      cake("dort-cokoladovy", "Čokoládový dort", 690, "Kulatý dort pro osm osob z kakaových korpusů, čokoládového krému a hořké polevy, ozdobený čokoládovými hoblinami.", 72),
      cake("dort-medovnik", "Medovník", 790, "Kulatý vrstvený dort pro osm osob z tenkých medových korpusů, plněný krémem ze zakysané smetany a ořechů.", 72),
      cake("dort-ovocny", "Ovocný dort se šlehačkou", 720, "Kulatý piškotový dort pro osm osob se šlehačkou, jahodami, borůvkami a ovocným želé nahoře.", 48),
      cake("dort-mrkvovy", "Mrkvový dort", 650, "Kulatý dort pro osm osob z mrkvových korpusů s ořechy a krémem ze smetanového sýra.", 96),
      cake("dort-orechovy", "Ořechový dort", 760, "Kulatý dort pro osm osob z ořechových korpusů, plněný karamelovým krémem a ozdobený praženými lískovými ořechy.", 72),
      cake("dort-tvarohovy", "Tvarohový dort", 690, "Kulatý dort pro osm osob s tvarohovým krémem na piškotovém korpusu, zdobený ovocným želé.", 48),
    ],
  },
];

/**
 * The settings row of the demo: opening hours, the share of Counter Stock Reservations may take after a
 * Cutoff, and the limits (in haléře). They are literals, so a reseed puts back what the owner changed.
 */
export const DEMO_SETTINGS = {
  opensAt: "09:00",
  closesAt: "21:00",
  afterCutoffSharePercent: 50,
  newCustomerTotalMinor: 50_000, // 500 Kč
  newCustomerPiecesPerProduct: 10,
  regularTotalMinor: 100_000, // 1,000 Kč
  noShowLimit: 2,
  noShowDays: 90,
  prepaidTotalMinor: 250_000, // 2,500 Kč
};

export type DemoReservation = {
  /** Pickup day relative to today in Prague: -3 ... +7. */
  dayOffset: number;
  /** "HH:mm", a 15-minute step from 09:00 to 20:45. */
  pickupTime: string;
  /**
   * "served" (today only): picked up when the pickup time has already passed, otherwise confirmed.
   * The status of any other day does not depend on the time of day.
   */
  status: "pending" | "confirmed" | "picked_up" | "cancelled" | "served";
  channel: "web" | "phone";
  name: string;
  /** E.164, from the unused range +420 700 000 xxx. */
  phone: string;
  note?: string;
  /** [Product slug, quantity]. Only Products baked every day, with a run at or before the pickup time. */
  items: [slug: string, quantity: number][];
};

// Confirmed Reservations of past days are No-shows. Pending ones are over the Guest limit
// (500 Kč or 10 pieces of one Product), and web cake orders are over it too. Today's 14:30
// Rohlík run holds only the 3 + 5 confirmed pieces of ADR 0001's example (60 + 8 = 68).
export const DEMO_RESERVATIONS: DemoReservation[] = [
  { dayOffset: -3, pickupTime: "09:30", status: "picked_up", channel: "web", name: "Jana Nováková", phone: "+420700000101", items: [["zitny-chleb", 1], ["rohlik", 6]] },
  { dayOffset: -3, pickupTime: "16:00", status: "picked_up", channel: "web", name: "Nguyen Thi Lan", phone: "+420700000102", items: [["banh-mi-bageta", 4], ["rohlik", 4]] },
  { dayOffset: -3, pickupTime: "18:15", status: "cancelled", channel: "web", name: "Petr Dvořák", phone: "+420700000103", items: [["houska", 10]] },
  { dayOffset: -2, pickupTime: "10:00", status: "picked_up", channel: "phone", name: "Marie Svobodová", phone: "+420700000104", note: "nakrájet", items: [["psenicno-zitny-chleb", 2], ["maslovy-croissant", 2]] },
  { dayOffset: -2, pickupTime: "12:15", status: "picked_up", channel: "web", name: "Tran Minh Quan", phone: "+420700000105", items: [["banh-mi-bageta", 6], ["sunkovy-zavijak", 2]] },
  { dayOffset: -2, pickupTime: "17:45", status: "confirmed", channel: "web", name: "Oksana Kovalenko", phone: "+420700000106", items: [["pirozky-brambory", 6], ["tvarohovy-kolac", 2]] },
  { dayOffset: -1, pickupTime: "09:15", status: "picked_up", channel: "web", name: "Martin Černý", phone: "+420700000107", items: [["rohlik", 8], ["houska", 4]] },
  { dayOffset: -1, pickupTime: "11:45", status: "picked_up", channel: "phone", name: "Tomáš Horák", phone: "+420700000108", note: "Na dortu nápis: Všechno nejlepší, Honzo!", items: [["dort-cokoladovy", 1]] },
  { dayOffset: -1, pickupTime: "14:00", status: "confirmed", channel: "web", name: "Eva Procházková", phone: "+420700000109", items: [["spaldovy-bochnik", 1], ["makovy-kolac", 2]] },
  { dayOffset: -1, pickupTime: "19:30", status: "cancelled", channel: "web", name: "Olena Bondarenko", phone: "+420700000110", items: [["tvarohovy-kolac", 3]] },
  { dayOffset: 0, pickupTime: "09:15", status: "served", channel: "web", name: "Lucie Králová", phone: "+420700000111", items: [["rohlik", 5], ["maslovy-croissant", 2]] },
  { dayOffset: 0, pickupTime: "11:30", status: "served", channel: "web", name: "Pham Thu Huong", phone: "+420700000112", items: [["banh-mi-bageta", 3], ["ecpocmak", 1]] },
  { dayOffset: 0, pickupTime: "12:45", status: "cancelled", channel: "web", name: "Jakub Veselý", phone: "+420700000113", items: [["zitny-chleb", 1]] },
  { dayOffset: 0, pickupTime: "15:30", status: "confirmed", channel: "web", name: "Ivana Marešová", phone: "+420700000114", items: [["rohlik", 3]] },
  { dayOffset: 0, pickupTime: "15:45", status: "confirmed", channel: "phone", name: "Pavel Beneš", phone: "+420700000115", note: "nakrájet", items: [["rohlik", 5], ["houska", 4]] },
  { dayOffset: 0, pickupTime: "16:15", status: "served", channel: "web", name: "Iryna Shevchenko", phone: "+420700000116", items: [["pirozky-maso", 4]] },
  { dayOffset: 0, pickupTime: "17:00", status: "confirmed", channel: "web", name: "Radek Kolář", phone: "+420700000117", items: [["psenicno-zitny-chleb", 2], ["tvarohovy-kolac", 2]] },
  { dayOffset: 0, pickupTime: "18:30", status: "pending", channel: "web", name: "Karolína Němcová", phone: "+420700000118", items: [["houska", 24], ["kaiserka", 12]] },
  { dayOffset: 1, pickupTime: "09:30", status: "confirmed", channel: "web", name: "Hana Procházková", phone: "+420700000119", items: [["zitny-chleb", 2], ["rohlik", 6]] },
  { dayOffset: 1, pickupTime: "13:15", status: "confirmed", channel: "web", name: "Nguyen Van Hai", phone: "+420700000120", items: [["banh-mi-bageta", 5]] },
  { dayOffset: 1, pickupTime: "18:00", status: "pending", channel: "web", name: "Zdeněk Fiala", phone: "+420700000121", items: [["rohlik", 40]] },
  { dayOffset: 2, pickupTime: "10:30", status: "confirmed", channel: "web", name: "Kateřina Malá", phone: "+420700000122", items: [["maslovy-croissant", 4], ["makovy-kolac", 1]] },
  { dayOffset: 2, pickupTime: "16:45", status: "confirmed", channel: "phone", name: "Yaroslava Melnyk", phone: "+420700000123", items: [["pirozky-maso", 12], ["pirozky-brambory", 12]] },
  { dayOffset: 3, pickupTime: "12:00", status: "confirmed", channel: "web", name: "Ondřej Marek", phone: "+420700000124", note: "nakrájet", items: [["selsky-chleb", 2]] },
  { dayOffset: 3, pickupTime: "15:00", status: "pending", channel: "web", name: "Linh Pham", phone: "+420700000125", note: "Dort je k narozeninám, svíčky si přineseme.", items: [["dort-medovnik", 1]] },
  { dayOffset: 4, pickupTime: "11:00", status: "confirmed", channel: "phone", name: "Soňa Veselá", phone: "+420700000126", note: "Bez ořechů, alergie.", items: [["dort-ovocny", 1]] },
  { dayOffset: 5, pickupTime: "09:45", status: "pending", channel: "web", name: "Dmytro Savchenko", phone: "+420700000127", items: [["zitny-chleb", 6], ["spaldovy-bochnik", 2]] },
  { dayOffset: 6, pickupTime: "14:15", status: "confirmed", channel: "web", name: "Bui Thanh Tam", phone: "+420700000128", items: [["banh-mi-bageta", 8], ["kaiserka", 6]] },
  { dayOffset: 7, pickupTime: "10:15", status: "pending", channel: "web", name: "Barbora Hájková", phone: "+420700000129", items: [["dort-mrkvovy", 1], ["kaiserka", 4]] },
  { dayOffset: 7, pickupTime: "19:00", status: "confirmed", channel: "web", name: "Jiří Kopecký", phone: "+420700000130", items: [["rohlik", 10], ["houska", 6]] },
];

/**
 * Bake Runs that the generated Reservations leave alone, so that ADR 0001's example holds in the full seed: today's
 * 14:30 Rohlík run is 68 (60 Counter Stock + the 3 + 5 pieces of the story).
 */
export const FROZEN_RUNS = [{ dayOffset: 0, slug: "rohlik", ovenTime: "14:30" }];
