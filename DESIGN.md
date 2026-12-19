# DESIGN.md: Bakery8

How the Bakery8 website looks and feels. Read it before you change any page. The approved picture is `.scratch/redesign/mockup.html` (open it in a browser). The section layout follows the DESIGN.md format of [awesome-design-md](https://github.com/voltagent/awesome-design-md).

## 1. Visual theme and atmosphere

A small neighbourhood bakery, calm and warm. A cream page, white cards, dark-brown text, one terracotta accent. Bread photos carry the colour, so the interface stays quiet around them. The look should feel like a printed menu, not like an app store.

- Light and fast: no animation library, no parallax, no autoplay.
- Motion is only short colour and border transitions (150 ms or less). Turn them off under `prefers-reduced-motion`.
- Decoration comes from typography and whitespace, not gradients or textures.

## 2. Colour palette and roles

Define these as Tailwind v4 theme colours in `src/app/globals.css` and use them by role. Don't use raw `amber-*` or `stone-*` classes any more.

| Token | Hex | Role |
|---|---|---|
| `cream` | `#FBF6EE` | Page background |
| `card` | `#FFFFFF` | Cards, panels, inputs |
| `ink` | `#2B1D14` | Body text and headings |
| `muted` | `#7A6656` | Secondary text, placeholders, the address |
| `line` | `#EADFD2` | Borders and dividers |
| `accent` | `#B4532A` | Main buttons, badges, active state, links on hover |
| `accent-hover` | `#9C4622` | Hover on accent fills |
| `soft` | `#F5E6DA` | Selected chips, panel headers, nav hover |
| `soft-ink` | `#8A3D1E` | Text on `soft`, Category labels |
| `fresh` | `#5B7A4A` | "Earliest pickup" line |
| `tint-picked-up` | `#E6F2E0` | Card of a picked-up Reservation (Vyzvednuto): light green |
| `tint-cancelled` | `#FBE6E3` | Card of a Cancelled Reservation (Zrušeno): light red |
| `tint-confirmed` | `#E3EEF9` | Card of a confirmed Reservation (Potvrzeno): light blue |
| `tint-confirmed-ink` | `#1F5FA8` | The "Potvrzeno" label on `tint-confirmed` |
| `tint-pending` | `#FBF1CF` | Card of a pending Reservation (Čeká na potvrzení): light yellow |
| `tint-no-show` | `#EEECEA` | Card of a No-show (Nevyzvednuto): light grey |

Text on `accent` is white.

**Status tints.** They are used only for a Reservation's whole card on the Staff desk (`/staff`) and on the Packing List (`/staff/baleni`, which shows only open Reservations, so yellow and blue). The status word stays on the card, and a closed card is not dimmed. `src/reservations/status-tint.ts` maps a status to its tint, and each card carries `data-status`. `ink` and `muted` text on every tint, and `tint-confirmed-ink` on `tint-confirmed`, keep a contrast of at least 4.5:1 (checked by `src/reservations/status-tint.test.ts`). Nothing else uses these colours: the decline and refund buttons keep their red.

## 3. Typography

- Headings, the brand name and Product names use **Lora** (600). It covers Latin, Czech, Vietnamese and Cyrillic.
- Everything else uses **Inter** (400, 500, 600).
- Load both with `next/font/google` (`latin`, `latin-ext`, `vietnamese`, `cyrillic` subsets). They are served from our own domain, so the browser makes no request to Google.
- Sizes: page title 40px (30px on a phone), section title 20px, Product name 18px, body 15px, small text 13px, Category label 11px uppercase with letter spacing.

## 4. Component styling

- **Card** (Product): white, 1px `line` border, 14px radius, photo on top in 4:3 with the "ilustrační foto" badge bottom-left. Below the photo come the Category label, the name (Lora), a two-line description, the earliest pickup with a clock icon, then the price and the action on one row. The border darkens on hover, and the card has no shadow.
- **Add button**: an accent pill, "Přidat". Once the Product is in the Cart, the button turns into a stepper `− n +` with an accent outline.
- **Inputs and selects**: white, 1px `line` border, 12px radius, 46px tall, with an icon on the left where it helps (search).
- **Header nav item**: a pill with an icon and text. Its hover and active state is a `soft` fill. The language button is outlined and shows the code ("CS ▾").
- **Dropdown and modal**: white, 12px radius, a soft shadow. The current item is in accent and bold.
- **Floating buttons**: 56px circles bottom-right, white with a soft shadow. The open one is filled accent. The Cart button carries a count badge.
- **Floating panel**: 400×~560px, 18px radius, a `soft` header with an icon, title and link to the full page, and a small tail that points at its button.
- **Primary action** ("K rezervaci", "Rezervovat"): a full-width accent block, 12px radius. Use only one per view.

## 5. Layout principles

- Content width up to 1280px (`max-w-7xl`), with 28px side padding on desktop and 16px on a phone.
- Product grid: 1 column, 2 from 640px, 3 from 768px, 4 from 1024px. Gap 18px.
- The header is sticky: logo, name and address on the left; AI asistent, Košík and language on the right.
- The footer holds the demo note and the links "Zdroje fotografií" and "Pro personál".
- Spacing steps: 4, 8, 12, 16, 22, 28px.

## 6. Depth and elevation

The page is flat. Only floating things have a shadow: the floating buttons, the floating panel, dropdowns and modals. Use one soft warm shadow, `0 8px 24px rgba(60,30,10,.12)`. Cards have borders, not shadows.

## 7. Do's and don'ts

- Do keep one accent colour, and let the photos be the colour.
- Do write every visible text through `messages/*.json` in all five languages.
- Do keep tap targets at least 40px on a phone.
- Don't add gradients, glows, blur, or animated backgrounds.
- Don't use flags for languages. Use the language's own name.
- Don't put more than one primary action on a view.

## 8. Responsive behaviour

- Below 768px the header shows the logo, name and address, and one burger button. The burger opens a sheet from the bottom with AI asistent, Košík (count), Jazyk and the address. "Jazyk" opens a modal with the five languages.
- From 768px the header shows the nav items with text. The language menu is a dropdown.
- Floating panels become bottom sheets on a phone (full width, about 90% of the screen height).
- The search, Category and sort controls sit on one row from 768px. On a phone the search box takes its own row, and the two selects share the row below it.

## 9. Agent prompt guide

When you build or change a page:
1. Start from `.scratch/redesign/mockup.html` and this file.
2. Use the colour tokens and the two fonts, never raw hex in components.
3. Put the new visible strings in `messages/cs.json` first, then translate them into en, vi, uk and ru.
4. Check the page at 375px, 768px and 1280px wide.
