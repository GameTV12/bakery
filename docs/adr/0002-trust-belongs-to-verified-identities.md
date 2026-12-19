# Trust belongs to verified identities, not to phone numbers

Higher limits (**Regular**) are earned only by a verified identity: a Google account, a Telegram account, or a phone number that **Staff** entered after a call. Anyone can type someone else's phone number into the website, so a **Guest** always gets the limits of a new **Customer**. Guest **No-shows** are remembered by phone number, but they count only against later Guest **Reservations** with that number, so nobody can spoil a Regular's record by reserving in her name. When two sources verify the same phone number (a Telegram contact and a call), their histories merge.

## Considered Options

- **Phone number as the key for everything** (our first idea): simplest, and Regulars who only ever phone keep their status on the website. But a competitor who types a Regular's number gets her limits, and his No-shows land on her record.
- **SMS verification of every phone number**: closes the gap, but every message costs money and it needs an SMS provider account.

## Consequences

- A Regular who has only ever phoned starts on the website at the new-Customer limit, unless she signs in with Telegram and shares her number, or pays in advance.
- A fresh identity can do at most one new-Customer limit's worth of damage (500 Kč unpaid), which bounds what spam can cost.

**Update:** ADR 0003 drops Telegram. A verified identity is now a Google account or a phone number that Staff entered after a call. A Regular who has only ever phoned starts on the website at the new-Customer limit unless she pays in advance, and no histories merge.
