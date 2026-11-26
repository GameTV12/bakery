# 07: Staff sign-in and the reservations desk

**What to build:** Staff sign in and see the day's Reservations by pickup time. Reservations waiting for confirmation come first, so Staff can call the Customer and confirm or decline. Reservations nobody picked up by closing show as No-shows.

**Blocked by:** 03 Demo catalog, Standard Schedule and seed

**Status:** ready-for-agent

**Tests first:** a Staff route-protection test, then service tests for the desk and for No-shows, using the fake clock.

- [ ] Staff sign in with email and password, and sign-up can't be reached.
- [ ] Without a session, every Staff page redirects to sign-in and every Staff API route returns 401. One test walks the list of Staff routes, and each later ticket adds its own routes to it.
- [ ] Reservations for a chosen day are listed by pickup time. Each shows its status, channel, items, total and the Customer's phone, which can be tapped to call.
- [ ] "Čeká na potvrzení" Reservations come first, with Confirm and Decline buttons.
- [ ] No-show is worked out when the data is read, with no scheduled job:
  - at 20:59 on the pickup day, a confirmed Reservation shows Potvrzeno;
  - from 21:00, and on later days, it shows Nevyzvednuto;
  - picked-up and cancelled Reservations never show as No-shows.
  Tested with the fake clock.
