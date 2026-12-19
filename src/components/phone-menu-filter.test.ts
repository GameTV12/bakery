import { describe, expect, it } from "vitest";
import { filterPhoneMenu } from "./phone-menu-filter";
import type { PhoneMenu } from "./phone-menu-picker";

const product = (id: number, name: string, bookable = true) => ({ id, name, price: "10 Kč", priceMinor: 1000, bookable });

// In the menu's order.
const menu: PhoneMenu = [
  { id: 1, name: "Chleby", products: [product(1, "Žitný chléb"), product(2, "Sýrový ROHLÍK")] },
  { id: 2, name: "Pečivo", products: [product(3, "Rohlík"), product(4, "Houska", false), product(5, "Đồ ăn")] },
  { id: 3, name: "Dorty", products: [product(6, "Medovník")] },
];

const ids = (found: PhoneMenu) => found.map((category) => [category.id, category.products.map((p) => p.id)]);

describe("filterPhoneMenu", () => {
  it("gives every Product by Category, in the menu's order, for an empty query", () => {
    expect(filterPhoneMenu(menu, "")).toEqual(menu);
    expect(filterPhoneMenu(menu, "   ")).toEqual(menu);
  });

  it("ignores diacritics and case", () => {
    expect(ids(filterPhoneMenu(menu, "rohlik"))).toEqual([[1, [2]], [2, [3]]]);
    expect(ids(filterPhoneMenu(menu, "ROHLÍK"))).toEqual([[1, [2]], [2, [3]]]);
    expect(ids(filterPhoneMenu(menu, "zitny chleb"))).toEqual([[1, [1]]]);
    expect(ids(filterPhoneMenu(menu, "do an"))).toEqual([[2, [5]]]);
  });

  it("matches part of a word", () => {
    expect(ids(filterPhoneMenu(menu, "lik"))).toEqual([[1, [2]], [2, [3]]]);
  });

  it("drops the Categories that have no match and keeps the Products that cannot be booked", () => {
    expect(ids(filterPhoneMenu(menu, "hous"))).toEqual([[2, [4]]]);
  });

  it("gives an empty list when nothing matches", () => {
    expect(filterPhoneMenu(menu, "pizza")).toEqual([]);
  });
});
