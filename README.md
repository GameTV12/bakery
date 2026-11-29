# Bakery8

Bakery8 is a fictional Prague bakery, built as a demo: customers reserve bread and pastry on the website or in Telegram, and every Reservation lands in a Bake Run, so the Bake Plan of each day builds itself. Nothing here is a real business. Do not enter real data.

Live site: https://bakery8.vercel.app

## Demo Staff account

The Staff screens use this owner account. It is public on purpose, because this is a test site.

- Email: `majitel@bakery8.test`
- Password: `bakery8-demo`

Sign in at `/staff/prihlaseni`. The reservations desk is `/staff` (a day is `/staff?den=YYYY-MM-DD`): Reservations waiting for confirmation come first, with Potvrdit and Odmítnout. The header of every Staff page links the three screens:

- **Rezervace** (`/staff`): the desk above.
- **Výdej** (`/staff/vydej`): the pickup counter. Scan the Customer's QR code with the camera ("Skenovat QR kód", it needs https or localhost and a camera), or search by code, name or phone ("nemcova" finds "Němcová"). A code or a phone number that matches one Reservation opens its pickup view (`/staff/vydej/<id>`) at once; a name always shows the list first, with "Otevřít" on each result. The pickup view shows the items, total and payment state, and "Vydáno" marks the Reservation picked up.
- **Balení** (`/staff/baleni`, a day is `?den=YYYY-MM-DD`): what is still to prepare, grouped by pickup hour.

Every `/staff` page and `/api/staff` route needs a Staff session.

The seed creates it and resets its password on every run. Re-run `npm run db:seed` to move the demo Reservations to today.
