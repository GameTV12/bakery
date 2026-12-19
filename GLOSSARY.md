# Bakery

A small takeaway bakery in Prague that bakes every day, sells over the counter, and lets people set products aside in advance for pickup.

## Language

### People

**Customer**:
A person who makes **Reservations**, whether on the website, in Telegram, or by phone through **Staff**.
_Avoid_: Client, user, buyer

**Guest**:
A **Customer** who reserves on the website without signing in with Google or Telegram (Czech: _host_).
_Avoid_: Anonymous user, visitor, unregistered user

**Regular**:
A **Customer**, other than a **Guest**, whose earlier **Reservations** were picked up and who has no recent **No-shows** (Czech: _stálý zákazník_).
_Avoid_: Loyal customer, VIP, trusted user

**Staff**:
The people who run the bakery: the owner, the administrator and the bakers.
_Avoid_: Operator, admin, employee, user

### Selling

**Product**:
Something the bakery bakes and sells, such as a bread, a pastry or a cake (Czech: _výrobek_).
_Avoid_: Dish, item, menu item, goods

**Category**:
The group a **Product** belongs to on the menu, such as breads, rolls, sweet pastry, savoury pastry or cakes (Czech: _kategorie_). Every **Product** is in exactly one.
_Avoid_: Type, section, kind

**Cart**:
The **Products** a **Customer** has picked on the website but not yet reserved (Czech: _košík_). Sending it makes one **Reservation**, or one per part when the **Customer** has split it to pick up some **Products** at another time.
_Avoid_: Basket, order, bag

**Reservation**:
A **Customer**'s request that the bakery set aside specific **Products** for pickup at one chosen date and time. The owner's own word for it (Czech: _rezervace_).
_Avoid_: Order, objednávka, booking, pre-order

**Pickup Code**:
The QR code and short code that identify a **Reservation** at the counter.
_Avoid_: Ticket, voucher, order number

**No-show**:
A **Reservation** that nobody picked up by closing time (Czech: _nevyzvednuto_).
_Avoid_: Abandoned, missed, expired

**Cancelled**:
A **Reservation** that the **Customer** called off or that **Staff** declined (Czech: _zrušeno_). The two look the same afterwards.
_Avoid_: Declined, rejected, odmítnuto

**Packing List**:
The **Reservations** of one day that still wait to be picked up, grouped by pickup hour, so that **Staff** can put them together before the **Customers** come (Czech: _balení_).
_Avoid_: Pick list, order list, packing slip

### Baking

**Bake Plan**:
The **Bake Runs** of one day and how many of each **Product** each one holds, for **Reservations** and for **Counter Stock** (Czech: _plán pečení_).
_Avoid_: Production plan, forecast, bake list

**Bake Run**:
A batch of one **Product** that comes out of the oven at a set time. **Reservations** are set aside from it rather than baked one by one (Czech: _várka_).
_Avoid_: Batch, bake slot, production run

**Cutoff**:
The moment after which a **Bake Run**'s quantity is fixed, so a later **Reservation** can only take from its **Counter Stock** (Czech: _uzávěrka_).
_Avoid_: Deadline, order deadline, lead time

**Counter Stock**:
The part of a **Bake Run** baked for walk-in customers and delivery platforms rather than for **Reservations**.
_Avoid_: Buffer, surplus, spare stock

**Standard Schedule**:
The weekly pattern of **Bake Runs** that the owner sets up, each with its time, **Cutoff** and usual **Counter Stock**. Every day's **Bake Plan** starts from it.
_Avoid_: Standard plan, routine, template

**Run Result**:
What Staff record about a **Bake Run** in the evening: the pieces left over, or the time its **Counter Stock** sold out (Czech: _výsledek várky_).
_Avoid_: Sales report, stock count, end-of-day report

**Suggestion**:
The **Counter Stock** that the **Run Results** of the last four same weekdays point to (Czech: _návrh_).
_Avoid_: Forecast, recommendation, prediction

**Recipe**:
The ingredients of a **Product** with the amount of each per piece (Czech: _recept_). Each line is a name, an amount and a unit (g, ml or ks).
_Avoid_: Formula, bill of materials

**Shopping List**:
What to buy for the **Bake Runs** of the next days: the **Recipes** summed over the pieces that the **Bake Plans** say to bake, from tomorrow on (Czech: _nákupní seznam_).
_Avoid_: Purchase order, supplies list

**Unmet Request**:
What a **Customer** asked the assistant for and no **Product** matched (Czech: _co hledali, ale nepečeme_). It is kept without any trace of who asked, and listed grouped for the owner.
_Avoid_: Failed search, lost sale
