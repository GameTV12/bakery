import { describe, expect, it } from "vitest";
import { GOOGLE_MAP_URL, mapLink } from "./map-link";

const GOOGLE = "https://www.google.com/maps/search/?api=1&query=Metro%20Ji%C5%99%C3%ADho%20z%20Pod%C4%9Bbrad%2C%20Praha";
const GEO = "geo:50.0778,14.4497?q=50.0778,14.4497(Metro%20Ji%C5%99%C3%ADho%20z%20Pod%C4%9Bbrad)";
const APPLE = "https://maps.apple.com/?q=Metro%20Ji%C5%99%C3%ADho%20z%20Pod%C4%9Bbrad&ll=50.0778,14.4497";

const PIXEL = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
const SAMSUNG =
  "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36";
const FIREFOX_ANDROID = "Mozilla/5.0 (Android 13; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0";
const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1";
const IPAD_OLD =
  "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1";
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";
const WINDOWS_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const LINUX_FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0";

describe("mapLink", () => {
  it.each([
    ["Pixel Chrome", PIXEL, 5, GEO],
    ["Samsung Internet", SAMSUNG, 5, GEO],
    ["Firefox on Android", FIREFOX_ANDROID, 5, GEO],
    ["iPhone Safari", IPHONE_SAFARI, 5, APPLE],
    ["iPhone Chrome", IPHONE_CHROME, 5, APPLE],
    ["an old iPad", IPAD_OLD, 5, APPLE],
    ["an iPad in desktop mode (Macintosh with a touch screen)", MAC, 5, APPLE],
    ["a Mac without a touch screen", MAC, 0, GOOGLE],
    ["Windows Chrome", WINDOWS_CHROME, 0, GOOGLE],
    ["Linux Firefox", LINUX_FIREFOX, 0, GOOGLE],
    ["no user agent", "", 0, GOOGLE],
  ])("%s", (_name, userAgent, maxTouchPoints, expected) => {
    expect(mapLink(userAgent, maxTouchPoints)).toBe(expected);
  });

  it("defaults to no touch points", () => {
    expect(mapLink(MAC)).toBe(GOOGLE);
  });

  it("exports the Google link that the server renders", () => {
    expect(GOOGLE_MAP_URL).toBe(GOOGLE);
  });
});
