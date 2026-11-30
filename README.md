# Bakery8

Bakery8 is a fictional Prague bakery, built as a demo: customers reserve bread and pastry on the website or in Telegram, and every Reservation lands in a Bake Run, so the Bake Plan of each day builds itself. Nothing here is a real business. Do not enter real data.

Live site: https://bakery8.vercel.app

## Demo Staff account

The Staff screens use this owner account. It is public on purpose, because this is a test site.

- Email: `majitel@bakery8.test`
- Password: `bakery8-demo`

Sign in at `/staff/prihlaseni`. The reservations desk is `/staff` (a day is `/staff?den=YYYY-MM-DD`): Reservations waiting for confirmation come first, with Potvrdit and Odmítnout. The header of every Staff page links the screens:

- **Rezervace** (`/staff`): the desk above.
- **Výdej** (`/staff/vydej`): the pickup counter. Scan the Customer's QR code with the camera ("Skenovat QR kód", it needs https or localhost and a camera), or search by code, name or phone ("nemcova" finds "Němcová"). A code or a phone number that matches one Reservation opens its pickup view (`/staff/vydej/<id>`) at once; a name always shows the list first, with "Otevřít" on each result. The pickup view shows the items, total and payment state, and "Vydáno" marks the Reservation picked up.
- **Balení** (`/staff/baleni`, a day is `?den=YYYY-MM-DD`): what is still to prepare, grouped by pickup hour.
- **Plán pečení** (`/staff/peceni`, a day is `?den=YYYY-MM-DD`): the day's Bake Runs by oven time with totals ("Rohlík 14:30 — 68 (60 + 8 rezervací)"), a lock on runs whose Cutoff has passed, and what is new since your own last visit. "Tisk plánu" opens its print view (`/staff/peceni/tisk`), one A4 page for the kitchen.
- **Přehled** (`/staff/prehled`): the owner's 14-day overview of reserved pieces per day and Product, with when each Reservation came in. Big and made-to-order Reservations are highlighted, and "Nové od včerejška" (`?nove=1`) keeps the recent ones.
- **Nastavení** (`/staff/nastaveni`): the owner's settings. **Výrobky** edits the catalog in Czech (name, short description, category, price, photo, made to order): saving translates it into English, Vietnamese, Ukrainian and Russian with AI, and the translations can be edited. When the model does not answer, the Product is saved anyway and its translations are marked missing (Customers see Czech). **Standardní rozvrh** (`/staff/nastaveni/rozvrh`) has the Bake Runs of every Product: oven time, weekdays, Cutoff and Counter Stock. **Pult na jeden den** (`/staff/nastaveni/den`) changes the Counter Stock of one run on one day. **Limity** (`/staff/nastaveni/limity`) sets what a Customer may reserve without paying and the share of Counter Stock that Reservations may take after the Cutoff. A change counts from the very next Reservation. The demo seed puts every setting back.

Every `/staff` page and `/api/staff` route needs a Staff session.

The seed creates it and resets its password on every run. Re-run `npm run db:seed` to move the demo Reservations to today.
