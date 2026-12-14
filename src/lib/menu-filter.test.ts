import { describe, expect, it } from "vitest";
import { filterMenu, type MenuProduct, type MenuQuery, menuQueryString, readMenuQuery } from "./menu-filter";

const bread = { slug: "chleby", name: "Chleby" };
const rolls = { slug: "pecivo", name: "Pečivo" };
const item = (id: number, name: string, priceMinor: number, category = rolls): MenuProduct => ({
  id,
  name,
  description: "",
  priceMinor,
  photo: null,
  category,
  earliest: null,
});

const everything: MenuQuery = { q: "", typ: null, razeni: null };
const ids = (items: MenuProduct[]) => items.map((i) => i.id);

// In the menu's order.
const menu = [
  item(1, "Žitný chléb", 7900, bread),
  item(2, "Rohlík", 450),
  item(3, "Houska", 450),
  item(4, "Sýrový ROHLÍK", 1200),
  item(5, "Đồ ăn", 3000, bread),
];

describe("filterMenu", () => {
  it("gives everything in the menu's order for an empty query", () => {
    expect(ids(filterMenu(menu, everything))).toEqual([1, 2, 3, 4, 5]);
  });

  it("finds a name without diacritics, whatever the case", () => {
    expect(ids(filterMenu(menu, { ...everything, q: "rohlik" }))).toEqual([2, 4]);
    expect(ids(filterMenu(menu, { ...everything, q: "ŽITNY CHLEB" }))).toEqual([1]);
  });

  it("ignores the diacritics typed in the query too", () => {
    expect(ids(filterMenu(menu, { ...everything, q: "Rohlík" }))).toEqual([2, 4]);
  });

  it("matches Vietnamese đ as d", () => {
    expect(ids(filterMenu(menu, { ...everything, q: "do an" }))).toEqual([5]);
    expect(ids(filterMenu(menu, { ...everything, q: "đồ" }))).toEqual([5]);
  });

  it("ignores spaces around the query", () => {
    expect(ids(filterMenu(menu, { ...everything, q: "  houska " }))).toEqual([3]);
  });

  it("gives nothing when no name matches", () => {
    expect(filterMenu(menu, { ...everything, q: "pizza" })).toEqual([]);
  });

  it("keeps one Category by its slug", () => {
    expect(ids(filterMenu(menu, { ...everything, typ: "chleby" }))).toEqual([1, 5]);
  });

  it("combines the search and the Category", () => {
    expect(ids(filterMenu(menu, { q: "rohlik", typ: "chleby", razeni: null }))).toEqual([]);
    expect(ids(filterMenu(menu, { q: "rohlik", typ: "pecivo", razeni: null }))).toEqual([2, 4]);
  });

  it("sorts by price up, ties keeping the menu's order", () => {
    expect(ids(filterMenu(menu, { ...everything, razeni: "cena-vzestupne" }))).toEqual([2, 3, 4, 5, 1]);
  });

  it("sorts by price down, ties keeping the menu's order", () => {
    expect(ids(filterMenu(menu, { ...everything, razeni: "cena-sestupne" }))).toEqual([1, 5, 4, 2, 3]);
  });

  it("does not change the list it is given", () => {
    const copy = [...menu];
    filterMenu(menu, { ...everything, razeni: "cena-sestupne" });
    expect(menu).toEqual(copy);
  });
});

describe("readMenuQuery", () => {
  it("reads the three parameters", () => {
    const params = new URLSearchParams("q=rohlik&typ=pecivo&razeni=cena-sestupne");
    expect(readMenuQuery(params)).toEqual({ q: "rohlik", typ: "pecivo", razeni: "cena-sestupne" });
  });

  it("gives the defaults for an empty address", () => {
    expect(readMenuQuery(new URLSearchParams())).toEqual(everything);
  });

  it("reads an unknown sort as Doporučené", () => {
    expect(readMenuQuery(new URLSearchParams("razeni=nahodne")).razeni).toBeNull();
  });

  it("reads an unknown Category as Vše when it is given the known ones", () => {
    const params = new URLSearchParams("typ=pizza");
    expect(readMenuQuery(params, ["chleby", "pecivo"]).typ).toBeNull();
    expect(readMenuQuery(new URLSearchParams("typ=pecivo"), ["chleby", "pecivo"]).typ).toBe("pecivo");
  });

  it("reads an empty typ as Vše", () => {
    expect(readMenuQuery(new URLSearchParams("typ=")).typ).toBeNull();
  });
});

describe("menuQueryString", () => {
  it("leaves the defaults out", () => {
    expect(menuQueryString(everything)).toBe("");
  });

  it("writes only what differs from the defaults", () => {
    expect(menuQueryString({ q: "rohlik", typ: null, razeni: null })).toBe("q=rohlik");
    expect(menuQueryString({ q: "", typ: "dorty", razeni: null })).toBe("typ=dorty");
    expect(menuQueryString({ q: "", typ: null, razeni: "cena-vzestupne" })).toBe("razeni=cena-vzestupne");
  });

  it("round-trips a full query, also with spaces and diacritics", () => {
    const query: MenuQuery = { q: "žitný chléb & co", typ: "chleby", razeni: "cena-sestupne" };
    expect(readMenuQuery(new URLSearchParams(menuQueryString(query)))).toEqual(query);
  });
});
