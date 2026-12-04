/**
 * The eval set of the assistant (ticket 12): realistic Customer messages against the demo catalog
 * (`src/db/demo-data.ts`, the words in `src/db/demo-descriptors.ts`) and the Products that are acceptable
 * for each. `scripts/ai-eval.mts` runs it against real models; no test does.
 */

/** The language the Customer writes in. "sk" cases are Czech mixed with Slovak, as real Customers write. */
export const EVAL_LANGUAGES = ["cs", "sk", "uk", "ru", "vi", "en"] as const;
export type EvalLanguage = (typeof EVAL_LANGUAGES)[number];

/**
 * odd: described, not named (a shape, a filling, a use). mixed: languages mixed in one message. typo. multi: several
 * Products, with quantities, in one message. refinement: several messages, only the last turn is scored. not_baked:
 * the bakery does not bake it, so the right answer is "not found".
 */
export const EVAL_KINDS = ["odd", "mixed", "typo", "multi", "refinement", "not_baked"] as const;
export type EvalKind = (typeof EVAL_KINDS)[number];

/** What one request of the Customer should get: any of these Product slugs, or "the bakery does not bake it". */
export type Expected = { slugs: string[] } | { notBaked: true };

export type EvalCase = {
  id: string;
  language: EvalLanguage;
  kind: EvalKind;
  /** The Customer's messages in order; the last one is scored. */
  messages: string[];
  /** One entry per request in the last message. */
  expected: Expected[];
};

const one = (...slugs: string[]): Expected => ({ slugs });
const notBaked: Expected = { notBaked: true };

export const EVAL_CASES: EvalCase[] = [
  // Czech: odd descriptions
  { id: "cs-odd-ecpocmak", language: "cs", kind: "odd", messages: ["trojúhelníková buchta s masem a dírou uprostřed"], expected: [one("ecpocmak")] },
  { id: "cs-odd-pirozky", language: "cs", kind: "odd", messages: ["takové ty malé pečené kapsičky bez masa, jaké dělala babička, jen s bramborovou náplní"], expected: [one("pirozky-brambory")] },
  { id: "cs-odd-snek", language: "cs", kind: "odd", messages: ["ta stočená věc ze sladkého těsta se skořicí a cukrovou polevou"], expected: [one("skoricovy-snek")] },
  { id: "cs-odd-vetrnik", language: "cs", kind: "odd", messages: ["malý kulatý dezert ke kávě, co jsem jedla u babičky v neděli, uvnitř dutý a plný krému, nahoře lesklý a hnědý"], expected: [one("vetrnik")] },
  { id: "cs-odd-klobasnik", language: "cs", kind: "odd", messages: ["buchta s celou klobásou uvnitř, na svačinu"], expected: [one("klobasnik")] },
  { id: "cs-odd-hamburger", language: "cs", kind: "odd", messages: ["něco kulatého a měkkého na hamburgery"], expected: [one("bramborova-bulka", "vicezrnna-bulka", "kaiserka")] },
  { id: "cs-odd-babovka", language: "cs", kind: "odd", messages: ["takový ten vysoký hnědobílý moučník z formy s dírou uprostřed, jaký se peče na kávu k nedělnímu obědu"], expected: [one("babovka")] },
  // Czech mixed with English
  { id: "cs-mixed-kolac", language: "cs", kind: "mixed", messages: ["Dobrý den, I would like koláč s mákem, please"], expected: [one("makovy-kolac")] },
  // Czech: typos and no accents
  { id: "cs-typo-rohlyky", language: "cs", kind: "typo", messages: ["rohlýky 10 kusu"], expected: [one("rohlik")] },
  { id: "cs-typo-kolac", language: "cs", kind: "typo", messages: ["makovy kolac prosim"], expected: [one("makovy-kolac")] },
  { id: "cs-typo-croissant", language: "cs", kind: "typo", messages: ["croisant s cokoladou"], expected: [one("cokoladovy-croissant")] },
  { id: "cs-typo-zavin", language: "cs", kind: "typo", messages: ["jableny zavýn s rozinkama"], expected: [one("jablecny-zavin")] },
  // Czech: several Products with quantities
  {
    id: "cs-multi-pecivo",
    language: "cs",
    kind: "multi",
    messages: ["2 rohlíky, 3 housky a koláč s mákem"],
    expected: [one("rohlik"), one("houska"), one("makovy-kolac")],
  },
  {
    id: "cs-multi-syrove",
    language: "cs",
    kind: "multi",
    messages: ["10 sýrových rohlíků a 6 žemlí na sobotu"],
    expected: [one("syrovy-rohlik"), one("zemle")],
  },
  {
    id: "cs-multi-dort",
    language: "cs",
    kind: "multi",
    messages: ["čokoládový dort na neděli a 12 koláčů s povidly"],
    expected: [one("dort-cokoladovy"), one("povidlovy-kolac")],
  },
  // Czech: refinements, only the last turn is scored
  { id: "cs-refine-mak", language: "cs", kind: "refinement", messages: ["něco sladkého", "s mákem"], expected: [one("makovy-kolac")] },
  {
    id: "cs-refine-chleb",
    language: "cs",
    kind: "refinement",
    messages: ["chci nějaký chleba", "tmavý, se semínky"],
    expected: [one("slunecnicovy-chleb", "vicezrnny-chleb", "spaldovy-bochnik")],
  },
  { id: "cs-refine-pirozky", language: "cs", kind: "refinement", messages: ["máte nějaké pirožky?", "ty s masem"], expected: [one("pirozky-maso")] },
  { id: "cs-refine-dort", language: "cs", kind: "refinement", messages: ["potřebuju dort na oslavu", "s ořechy a karamelem"], expected: [one("dort-orechovy", "dort-medovnik")] },
  // Czech: not baked
  { id: "cs-not-baked-sushi", language: "cs", kind: "not_baked", messages: ["máte sushi?"], expected: [notBaked] },

  // Slovak mixed with Czech
  { id: "sk-mixed-rozok", language: "sk", kind: "mixed", messages: ["Dobrý den, chcel bych sýrový rožok, prosím"], expected: [one("syrovy-rohlik")] },
  { id: "sk-mixed-chlieb", language: "sk", kind: "mixed", messages: ["bramborový chlieb s kmínom, prosím, ten dlhý"], expected: [one("bramborovy-chleb")] },
  {
    id: "sk-multi-zaviak",
    language: "sk",
    kind: "multi",
    messages: ["dám si 2 šunkové záviaky a 4 pirožky s mäsom"],
    expected: [one("sunkovy-zavijak"), one("pirozky-maso")],
  },
  { id: "sk-not-baked-zmrzlina", language: "sk", kind: "not_baked", messages: ["máte aj zmrzlinu?"], expected: [notBaked] },

  // Czech mixed with Ukrainian, Russian and Vietnamese: Czech product names inside the Customer's own language
  { id: "uk-mixed-kolac", language: "uk", kind: "mixed", messages: ["Добрий день, мені потрібен makový koláč на завтра, будь ласка"], expected: [one("makovy-kolac")] },
  { id: "ru-mixed-chleb", language: "ru", kind: "mixed", messages: ["Здравствуйте, у вас есть žitný chléb? Мне нужен один, пожалуйста"], expected: [one("zitny-chleb", "psenicno-zitny-chleb", "selsky-chleb")] },
  { id: "vi-mixed-croissant", language: "vi", kind: "mixed", messages: ["Dobrý den, cho mình 2 máslový croissant nhé, cảm ơn"], expected: [one("maslovy-croissant")] },

  // Ukrainian
  { id: "uk-odd-pirizhky", language: "uk", kind: "odd", messages: ["маленькі пиріжки з м'ясом і цибулею"], expected: [one("pirozky-maso", "ecpocmak")] },
  { id: "uk-odd-hlib", language: "uk", kind: "odd", messages: ["хліб з насінням соняшнику"], expected: [one("slunecnicovy-chleb", "vicezrnny-chleb", "spaldovy-bochnik")] },
  {
    id: "uk-multi-bulochky",
    language: "uk",
    kind: "multi",
    messages: ["2 булочки з маком і 3 круасани з маслом"],
    expected: [one("makovy-kolac"), one("maslovy-croissant")],
  },
  {
    id: "uk-refine-shokolad",
    language: "uk",
    kind: "refinement",
    messages: ["щось солодке", "з шоколадом"],
    expected: [one("cokoladovy-croissant", "dort-cokoladovy")],
  },
  { id: "uk-not-baked-borsch", language: "uk", kind: "not_baked", messages: ["у вас є борщ?"], expected: [notBaked] },

  // Russian
  { id: "ru-odd-bulka", language: "ru", kind: "odd", messages: ["круглая мягкая булочка для гамбургера"], expected: [one("bramborova-bulka", "vicezrnna-bulka", "kaiserka")] },
  { id: "ru-odd-shtrudel", language: "ru", kind: "odd", messages: ["длинный яблочный рулет с корицей и изюмом"], expected: [one("jablecny-zavin")] },
  {
    id: "ru-refine-tvorog",
    language: "ru",
    kind: "refinement",
    messages: ["что-нибудь сладкое с творогом", "нет, лучше большой торт"],
    expected: [one("dort-tvarohovy")],
  },
  { id: "ru-not-baked-pelmeni", language: "ru", kind: "not_baked", messages: ["есть пельмени?"], expected: [notBaked] },

  // Vietnamese
  { id: "vi-odd-banh-mi", language: "vi", kind: "odd", messages: ["bánh mì nhỏ giòn để kẹp thịt kiểu Việt"], expected: [one("banh-mi-bageta", "bageta")] },
  { id: "vi-typo-hat", language: "vi", kind: "typo", messages: ["banh mi hat huong duong"], expected: [one("slunecnicovy-chleb", "vicezrnny-chleb", "spaldovy-bochnik")] },
  {
    id: "vi-multi-banh",
    language: "vi",
    kind: "multi",
    messages: ["cho tôi 5 bánh mì bageta Việt Nam và 2 bánh sừng bò bơ"],
    expected: [one("banh-mi-bageta"), one("maslovy-croissant")],
  },
  { id: "vi-not-baked-pho", language: "vi", kind: "not_baked", messages: ["bên bạn có phở không?"], expected: [notBaked] },

  // English
  { id: "en-odd-strudel", language: "en", kind: "odd", messages: ["that long rolled pastry with paper-thin dough that my grandmother made, with apples inside"], expected: [one("jablecny-zavin")] },
  { id: "en-odd-croissant", language: "en", kind: "odd", messages: ["a crescent-shaped flaky buttery pastry"], expected: [one("maslovy-croissant")] },
  {
    id: "en-refine-cake",
    language: "en",
    kind: "refinement",
    messages: ["something sweet with chocolate", "no, a whole cake for 8 people"],
    expected: [one("dort-cokoladovy")],
  },
  {
    id: "en-multi-rolls",
    language: "en",
    kind: "multi",
    messages: ["I'd like 10 rolls, two baguettes and a poppy seed pastry"],
    expected: [one("rohlik", "houska", "zemle", "kaiserka", "celozrnny-rohlik", "syrovy-rohlik"), one("bageta"), one("makovy-kolac")],
  },
  { id: "en-not-baked-juice", language: "en", kind: "not_baked", messages: ["do you sell orange juice?"], expected: [notBaked] },
];
