import sqlite3
from datetime import datetime, timedelta

DB_PATH = "maya.db"


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # lets us read columns by name
    return conn


def init_db():
    conn = get_connection()
    conn.executescript("""
    CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS slots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slot_time TEXT NOT NULL UNIQUE,
        is_booked INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER NOT NULL,
        slot_id INTEGER NOT NULL,
        service TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'confirmed',
        FOREIGN KEY (customer_id) REFERENCES customers(id),
        FOREIGN KEY (slot_id) REFERENCES slots(id)
    );
    """)
    conn.commit()
    conn.close()


def seed_db():
    conn = get_connection()
    cur = conn.cursor()

    # Two sample customers
    cur.execute("INSERT OR IGNORE INTO customers (name, phone) VALUES (?, ?)",
                ("Riya Sharma", "9876543210"))
    cur.execute("INSERT OR IGNORE INTO customers (name, phone) VALUES (?, ?)",
                ("Aman Verma", "9123456780"))

    # 4 slots a day for the next 5 days
    times = ["10:00", "11:00", "14:00", "16:00"]
    for day in range(1, 6):
        date = (datetime.now() + timedelta(days=day)).strftime("%Y-%m-%d")
        for t in times:
            cur.execute("INSERT OR IGNORE INTO slots (slot_time) VALUES (?)",
                        (f"{date} {t}",))

    # One existing appointment for Riya (to test reschedule/cancel)
    cur.execute("SELECT COUNT(*) FROM appointments")
    if cur.fetchone()[0] == 0:
        riya = cur.execute("SELECT id FROM customers WHERE phone = ?",
                           ("9876543210",)).fetchone()["id"]
        slot = cur.execute("SELECT id FROM slots ORDER BY slot_time LIMIT 1").fetchone()["id"]
        cur.execute("INSERT INTO appointments (customer_id, slot_id, service) VALUES (?, ?, ?)",
                    (riya, slot, "Dental Checkup"))
        cur.execute("UPDATE slots SET is_booked = 1 WHERE id = ?", (slot,))

    conn.commit()
    conn.close()


if __name__ == "__main__":
    init_db()
    seed_db()
    print("Maya's database is ready.")