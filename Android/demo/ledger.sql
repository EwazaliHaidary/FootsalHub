CREATE TABLE demo_ledger_venue (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE demo_ledger_booking (reference TEXT PRIMARY KEY, venue_id INTEGER NOT NULL REFERENCES demo_ledger_venue(id), start_at TEXT NOT NULL, agreed_minor INTEGER NOT NULL CHECK(agreed_minor>0));
CREATE TABLE demo_ledger_payment (id INTEGER PRIMARY KEY, booking_ref TEXT NOT NULL REFERENCES demo_ledger_booking(reference), paid_at TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK(amount_minor>0));
CREATE TABLE demo_ledger_expense (id INTEGER PRIMARY KEY, venue_id INTEGER NOT NULL REFERENCES demo_ledger_venue(id), expense_date TEXT NOT NULL, title TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK(amount_minor>0));
INSERT INTO demo_ledger_venue VALUES (1,'سالون آزمایشی آفتاب'), (2,'سالون آزمایشی ستاره');
INSERT INTO demo_ledger_booking VALUES ('SAMPLE-01',1,'2026-03-20T13:30:00+04:30',50000), ('SAMPLE-02',1,'2026-03-20T22:30:00+04:30',80000), ('SAMPLE-03',2,'2026-03-21T11:00:00+04:30',45000);
INSERT INTO demo_ledger_payment VALUES (1,'SAMPLE-01','2026-03-20T19:29:00Z',50000), (2,'SAMPLE-02','2026-03-20T19:31:00Z',80000), (3,'SAMPLE-03','2026-03-21T08:00:00Z',45000);
INSERT INTO demo_ledger_expense VALUES (1,1,'2026-03-21','پاک‌کاری آزمایشی',90000), (2,2,'2026-03-21','برق آزمایشی',10000);
