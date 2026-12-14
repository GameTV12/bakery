# 06: Stock photos and the photo credits page

**What to build:** Real free stock photos for all 42 Products in place of the placeholders, and a page `/zdroje-fotografii` that credits every photo. This closes box 1 of `.scratch/bakery8/issues/04-product-photos.md`.

**Blocked by:** 01 New look, logo and site header

**Status:** ready-for-agent

**Tests first:** a unit test that every Product has exactly one manifest entry with a license from the allowed set (Pexels, CC0, CC BY 2.0/3.0/4.0, CC BY-SA 2.0/3.0/4.0) and an existing photo file. An e2e test that the credits page lists a known Product with its author and license link.

- [x] One manifest entry per Product: slug, source (Pexels or Wikimedia Commons), photo page URL, file URL, author, license name, license URL, `cropped` and an optional focus.
- [x] `npm run photos` downloads each file in the manifest (or only the slugs given) and crops it to 4:3 around the focus (default centre). It writes 800×600 WebP to `public/products/<slug>.webp`, so the paths and the seed stay as they are.
- [x] Before committing, look at every resulting photo and replace any that doesn't show the Product well.
- [x] `/zdroje-fotografii` lists every photo: thumbnail, Product name, author, a link to the source page and to the license, and "oříznuto" when it was cropped. For CC BY-SA it says that the cropped version is shared under the same license. It uses the shared Customer layout, and the footer links to it.
- [x] The "ilustrační foto" badge stays.
- [x] The AI mode of `scripts/generate-photos.mts`, the `ai` devDependency it needs and `src/db/photo-subjects.ts` (if nothing else uses it) are removed. The old `.jpg` files in `public/products/` go too, if nothing uses them.
- [x] Every new string is in all five languages.

## Comments

- Downloading the files needs the user's yes in the session that runs this ticket. Pexels images come from `images.pexels.com`, Wikimedia files from `upload.wikimedia.org`, or `commons.wikimedia.org/wiki/Special:FilePath/<name>?width=1600`.
- Licenses: Pexels needs no credit (credit it anyway, for consistency). CC BY needs author, license link and "changed". CC BY-SA also needs the cropped file shared under CC BY-SA. Dual-licensed GFDL / CC BY-SA files: use CC BY-SA. Pohled 111 files: the author is "Jiří Zelenka (Pohled 111)".
- Candidates found on 2026-12-13. The fit was judged from titles only: look at each photo, and verify the license on its page.

| Product | Photo page | License, author | Fit |
|---|---|---|---|
| medovník | https://www.pexels.com/photo/medovik-on-wooden-chopping-board-12106434/ | Pexels, Omar Essa | good |
| klobásník | https://commons.wikimedia.org/wiki/File:Klobasnek_with_cheese_little_czech.jpg | CC BY 4.0, Larry D. Moore | acceptable, small (1093×729) |
| ečpočmak | https://commons.wikimedia.org/wiki/File:Echpochmak2.jpg | CC BY-SA 3.0, Qweasdqwe | acceptable |
| pirožky (potato) | https://commons.wikimedia.org/wiki/File:Traditional_Eastern_Europe_Baked_Pirozhki_with_Potatoes.jpg | CC BY-SA 4.0, EgorovaSvetlana | good |
| pirožky (meat) | https://www.pexels.com/photo/close-up-photo-of-pirozhki-bread-8599648/ | Pexels, Polina Tankilevitch | acceptable |
| bánh mì bageta | https://www.pexels.com/photo/freshly-baked-bread-rolls-in-vietnamese-bakery-29349524/ | Pexels, Quân Nguyễn | good, portrait |
| kmínová tyčinka | https://commons.wikimedia.org/wiki/File:Österreichisches_Salzstangerl.JPG | CC BY-SA 4.0, Dr. Bernd Gross | good, panorama: crop |
| makový koláč | https://commons.wikimedia.org/wiki/File:4kolache.jpg | CC BY-SA 3.0, Jonathunder | good |
| tvarohový koláč | https://www.pexels.com/photo/close-up-shot-of-vatrushki-8599573/ | Pexels, Polina Tankilevitch | acceptable, portrait |
| bábovka | https://www.pexels.com/photo/delicious-marble-bundt-cake-on-decorative-plate-33623221/ | Pexels, Gundula Vogel | good |
| kaiserka | https://commons.wikimedia.org/wiki/File:Kaiserka_01.jpg | CC BY-SA 4.0, Jiří Zelenka (Pohled 111) | good |
| rohlík | https://commons.wikimedia.org/wiki/File:Rohlík,_houska_a_kaiserka.jpg | CC BY-SA 4.0, Jiří Zelenka (Pohled 111) | acceptable: crop to the rohlík |
| houska | https://commons.wikimedia.org/wiki/File:Houska.jpg | CC BY-SA 3.0, Ludek | good |
| jablečný závin | https://www.pexels.com/photo/freshly-baked-apple-strudel-on-wooden-board-36414757/ | Pexels, Gu Ko | good |
| šunkový závitek | https://www.pexels.com/photo/delicious-croissants-with-ham-and-cheese-36360463/ | Pexels, Vincent Rivaud | acceptable |
| bramborová bulka | https://www.pexels.com/photo/four-buns-on-a-wooden-cutting-board-28219383/ | Pexels, Baran Robin | weak: look for better |
| žitný chléb | https://www.pexels.com/photo/rustic-rye-bread-with-sunflower-seeds-30666166/ | Pexels, guvo59 | acceptable |
| špaldový bochník | https://www.pexels.com/photo/artisan-sourdough-bread-on-wooden-board-38667641/ | Pexels, Feyza Daştan | acceptable |
| ořechový chléb | https://www.pexels.com/photo/bread-with-seeds-19898674/ | Pexels, hiven zhu | acceptable |
| čokoládový croissant | https://www.pexels.com/photo/croissant-with-chocolate-on-wooden-board-8023959/ | Pexels, Mateusz Feliksik | good |
| máslový croissant | https://www.pexels.com/photo/delicious-croissant-in-close-up-view-19296861/ | Pexels, Marcelo Verfe | good |
| dort čokoládový | https://www.pexels.com/photo/cake-on-plate-15564375/ | Pexels, Kawê Rodrigues | good, portrait |
| dort mrkvový | https://www.pexels.com/photo/a-slice-of-carrot-cake-on-a-black-plate-10583649/ | Pexels, Zeynep Kaya | good |
| dort ořechový | https://www.pexels.com/photo/a-round-cake-with-walnuts-toppings-on-ceramic-plate-6133479/ | Pexels, Regina Ferraz | good, portrait |
| dort ovocný | https://www.pexels.com/photo/homemade-fruit-cake-on-wooden-board-12953678/ | Pexels, Elahe Rahimi | good |
| dort tvarohový | https://commons.wikimedia.org/wiki/File:Käsekuchen.JPG | CC BY-SA 3.0, Claus Ableiter | good |

- The other Products (see the slugs in `src/db/demo-data.ts`) still need candidates. Prefer landscape photos on a plain or wooden background.
- Done on 2026-12-14. The manifest is `src/db/photo-sources.ts`: 42 entries, 33 from Pexels and 9 from Wikimedia Commons. It adds an optional `zoom` for photos where the Product is small in the frame. The crop is `cropBox` in `src/db/photos.ts`. Commons files come through `commons.wikimedia.org/w/thumb.php`, because `upload.wikimedia.org` answered 429 to every request that day. Where the network goes through a proxy, Node's `fetch` needs `NODE_USE_ENV_PROXY=1` (and the proxy's CA in `NODE_EXTRA_CA_CERTS`). Every photo was looked at after the crop. Stand-ins:
  - pizza šnek is a savoury pinwheel with vegetables, because no free pizza-snail photo was found;
  - celozrnný rohlík is a gluten-free sesame rohlík;
  - makový koláč is cut from a tray of Moravian koláče.

  The `ai` package stays, because `src/lib/model.ts` uses it. The `.jpg` copies stay, because Telegram gets them. Eight Pexels authors come from the table above and were not confirmed again: Pexels pages answer 403 here, and a web search did not show them. They are slunecnicovy-chleb, bramborova-bulka, cokoladovy-croissant, tvarohovy-kolac, jablecny-zavin, babovka, pirozky-maso and dort-orechovy.
