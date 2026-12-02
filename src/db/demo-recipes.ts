/**
 * The demo Recipes: the ingredients of every demo Product (keyed by the slug of demo-data.ts) with the amount per ONE
 * piece. Plausible, not exact. The names are shared on purpose ("Mouka hladká" in a rohlík and in a koláč), so that the
 * Shopping List adds them up. src/db/seed.ts writes them to the database.
 */

import type { IngredientUnit } from "../recipes/fields";

export type DemoIngredient = { name: string; amount: number; unit: IngredientUnit };

const g = (name: string, amount: number): DemoIngredient => ({ name, amount, unit: "g" });
const ml = (name: string, amount: number): DemoIngredient => ({ name, amount, unit: "ml" });
const ks = (name: string, amount: number): DemoIngredient => ({ name, amount, unit: "ks" });

/** Yeast dough: flour, water, yeast and salt in the usual share of the flour. */
const dough = (flour: number, water = flour * 0.6): DemoIngredient[] => [
  g("Mouka hladká", flour),
  ml("Voda", Math.round(water)),
  g("Droždí", Math.round(flour * 0.02 * 100) / 100),
  g("Sůl", Math.round(flour * 0.02 * 100) / 100),
];

/** A sweet pastry: the dough with milk, butter, sugar and an egg yolk's worth of egg, then a filling. */
const sweet = (flour: number, filling: DemoIngredient[]): DemoIngredient[] => [
  g("Mouka hladká", flour),
  ml("Mléko", Math.round(flour * 0.45)),
  g("Droždí", Math.round(flour * 0.04 * 100) / 100),
  g("Sůl", Math.round(flour * 0.01 * 100) / 100),
  g("Máslo", Math.round(flour * 0.2)),
  g("Cukr", Math.round(flour * 0.15)),
  ks("Vejce", 0.25),
  ...filling,
];

/** A savoury pastry: a dough with a little butter, then a filling. */
const savoury = (flour: number, filling: DemoIngredient[]): DemoIngredient[] => [
  ...dough(flour, flour * 0.5),
  g("Máslo", Math.round(flour * 0.1)),
  ...filling,
];

/** A cake: sponge (flour, sugar, eggs, butter), whipped cream, then what makes it that cake. */
const cakeOf = (flavour: DemoIngredient[]): DemoIngredient[] => [
  g("Mouka hladká", 300),
  g("Cukr", 250),
  ks("Vejce", 8),
  g("Máslo", 200),
  ml("Šlehačka", 400),
  ...flavour,
];

export const DEMO_RECIPES: Record<string, DemoIngredient[]> = {
  // Breads: sourdough loaves of 500 to 800 g.
  "zitny-chleb": [g("Mouka žitná", 350), g("Mouka hladká", 150), ml("Voda", 380), g("Kvásek", 100), g("Sůl", 10), g("Kmín", 3)],
  "psenicno-zitny-chleb": [g("Mouka hladká", 300), g("Mouka žitná", 200), ml("Voda", 340), g("Kvásek", 80), g("Droždí", 5), g("Sůl", 10)],
  "spaldovy-bochnik": [g("Mouka špaldová", 400), ml("Voda", 280), g("Kvásek", 80), g("Sůl", 8), g("Slunečnicová semínka", 20)],
  "selsky-chleb": [g("Mouka žitná", 450), g("Mouka hladká", 250), ml("Voda", 520), g("Kvásek", 150), g("Sůl", 14), g("Kmín", 4)],
  "bramborovy-chleb": [g("Mouka hladká", 350), g("Mouka žitná", 100), g("Brambory", 200), ml("Voda", 250), g("Droždí", 8), g("Sůl", 10)],
  "slunecnicovy-chleb": [g("Mouka hladká", 300), g("Mouka žitná", 150), ml("Voda", 330), g("Kvásek", 80), g("Sůl", 10), g("Slunečnicová semínka", 70)],
  "vicezrnny-chleb": [g("Mouka hladká", 250), g("Mouka celozrnná", 200), ml("Voda", 340), g("Kvásek", 80), g("Sůl", 10), g("Slunečnicová semínka", 20), g("Lněné semínko", 20), g("Sezam", 15)],
  "orechovy-chleb": [g("Mouka hladká", 300), g("Mouka celozrnná", 150), ml("Voda", 320), g("Kvásek", 80), g("Sůl", 10), g("Ořechy", 80), g("Rozinky", 80)],

  // Rolls and baguettes.
  rohlik: dough(50, 28),
  houska: dough(60, 34),
  kaiserka: [...dough(65, 36), g("Máslo", 4), g("Mák", 1)],
  zemle: dough(55, 31),
  "bramborova-bulka": [...dough(55, 25), g("Brambory", 30)],
  "celozrnny-rohlik": [g("Mouka celozrnná", 35), g("Mouka hladká", 20), ml("Voda", 33), g("Droždí", 1.1), g("Sůl", 1.1)],
  "vicezrnna-bulka": [g("Mouka hladká", 40), g("Mouka celozrnná", 20), ml("Voda", 36), g("Droždí", 1.2), g("Sůl", 1.2), g("Slunečnicová semínka", 4), g("Lněné semínko", 4), g("Sezam", 3)],
  bageta: dough(220, 140),
  "banh-mi-bageta": [...dough(150, 90), g("Cukr", 5), ml("Olej", 5)],

  // Croissants and sweet pastry.
  "maslovy-croissant": [g("Mouka hladká", 55), g("Máslo", 28), ml("Mléko", 25), g("Cukr", 6), g("Droždí", 2), g("Sůl", 1), ks("Vejce", 0.1)],
  "cokoladovy-croissant": [g("Mouka hladká", 55), g("Máslo", 28), ml("Mléko", 25), g("Cukr", 6), g("Droždí", 2), g("Sůl", 1), ks("Vejce", 0.1), g("Čokoláda", 15)],
  "tvarohovy-kolac": sweet(80, [g("Tvaroh", 50), g("Vanilkový cukr", 1)]),
  "makovy-kolac": sweet(80, [g("Mák", 25)]),
  "povidlovy-kolac": sweet(80, [g("Povidla", 40)]),
  "jablecny-zavin": [g("Mouka hladká", 90), ml("Voda", 40), ml("Olej", 8), g("Sůl", 1), g("Jablka", 150), g("Cukr", 20), g("Skořice", 1), g("Rozinky", 15)],
  vanocka: [g("Mouka hladká", 500), ml("Mléko", 220), g("Droždí", 20), g("Máslo", 100), g("Cukr", 80), ks("Vejce", 2), g("Sůl", 5), g("Rozinky", 80), g("Mandle", 50)],
  "skoricovy-snek": sweet(85, [g("Skořice", 3), g("Hnědý cukr", 20)]),
  babovka: [g("Mouka hladká", 250), g("Cukr", 200), g("Máslo", 200), ks("Vejce", 4), ml("Mléko", 100), g("Kakao", 20), g("Prášek do pečiva", 8)],
  vetrnik: [g("Mouka hladká", 30), g("Máslo", 25), ks("Vejce", 1), ml("Voda", 40), ml("Šlehačka", 80), g("Cukr", 25), g("Čokoláda", 15)],

  // Savoury pastry.
  ecpocmak: savoury(110, [g("Mleté maso", 80), g("Cibule", 25)]),
  "pirozky-brambory": savoury(60, [g("Brambory", 70), g("Cibule", 15), g("Zakysaná smetana", 10)]),
  "pirozky-maso": savoury(65, [g("Mleté maso", 70), g("Cibule", 20)]),
  klobasnik: [...dough(70, 38), g("Máslo", 5), g("Klobása", 80)],
  "sunkovy-zavijak": [...dough(60, 33), g("Máslo", 6), g("Šunka", 40), g("Sýr", 20)],
  "syrovy-rohlik": [...dough(55, 31), g("Máslo", 3), g("Sýr", 30)],
  "spenatova-tasticka": savoury(65, [g("Špenát", 50), g("Sýr", 25), g("Cibule", 10)]),
  "pizza-snek": savoury(65, [g("Rajčatová omáčka", 20), g("Sýr", 25), g("Šunka", 15)]),
  "kminova-tycinka": [g("Mouka hladká", 30), ml("Voda", 14), g("Máslo", 4), g("Droždí", 0.6), g("Sůl", 0.8), g("Kmín", 0.5)],

  // Cakes, made to order.
  "dort-cokoladovy": cakeOf([g("Čokoláda", 250), g("Kakao", 40)]),
  "dort-medovnik": cakeOf([g("Med", 200), g("Zakysaná smetana", 300), g("Ořechy", 50)]),
  "dort-ovocny": cakeOf([g("Ovoce", 500), g("Piškot", 150)]),
  "dort-mrkvovy": cakeOf([g("Mrkev", 300), g("Ořechy", 100), g("Skořice", 4), g("Tvaroh", 250)]),
  "dort-orechovy": cakeOf([g("Ořechy", 250), g("Čokoláda", 100)]),
  "dort-tvarohovy": cakeOf([g("Tvaroh", 500), g("Zakysaná smetana", 200), g("Vanilkový cukr", 8)]),
};
