from app.database import get_connection


def _fail(reason, message=""):
    return {"success": False, "reason": reason, "message": message}


def verify_customer(phone, name):
    """Identity check: phone number AND name must both match."""
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT id, name FROM customers WHERE phone = ? AND LOWER(name) = LOWER(?)",
            (phone.strip(), name.strip()),
        ).fetchone()
        if row is None:
            return _fail("verification_failed",
                         "Phone number and name do not match our records.")
        return {"success": True, "customer_id": row["id"], "name": row["name"]}
    finally:
        conn.close()


def check_availability(date):
    """date format: YYYY-MM-DD"""
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT id, slot_time FROM slots WHERE is_booked = 0 AND slot_time LIKE ? ORDER BY slot_time",
            (f"{date}%",),
        ).fetchall()
        if not rows:
            return _fail("no_slots", f"No free slots on {date}.")
        return {
            "success": True,
            "date": date,
            "available_slots": [{"slot_id": r["id"], "time": r["slot_time"][11:]} for r in rows],
        }
    finally:
        conn.close()


def get_customer_appointments(customer_id):
    """Lists only this customer's active appointments."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """SELECT a.id AS appointment_id, a.service, s.slot_time
               FROM appointments a JOIN slots s ON a.slot_id = s.id
               WHERE a.customer_id = ? AND a.status = 'confirmed'
               ORDER BY s.slot_time""",
            (customer_id,),
        ).fetchall()
        return {"success": True, "appointments": [dict(r) for r in rows]}
    finally:
        conn.close()


def book_appointment(customer_id, slot_id, service):
    conn = get_connection()
    try:
        customer = conn.execute("SELECT id FROM customers WHERE id = ?",
                                (customer_id,)).fetchone()
        if customer is None:
            return _fail("customer_not_found")

        # Claim the slot only if it is still free
        cur = conn.execute("UPDATE slots SET is_booked = 1 WHERE id = ? AND is_booked = 0",
                           (slot_id,))
        if cur.rowcount == 0:
            conn.rollback()
            return _fail("slot_unavailable", "That slot is no longer available.")

        cur = conn.execute(
            "INSERT INTO appointments (customer_id, slot_id, service) VALUES (?, ?, ?)",
            (customer_id, slot_id, service),
        )
        booking_id = cur.lastrowid
        conn.commit()

        slot_time = conn.execute("SELECT slot_time FROM slots WHERE id = ?",
                                 (slot_id,)).fetchone()["slot_time"]
        return {"success": True, "booking_id": booking_id,
                "slot_time": slot_time, "service": service}
    except Exception as e:
        conn.rollback()
        return _fail("database_error", str(e))
    finally:
        conn.close()


def reschedule_appointment(customer_id, appointment_id, new_slot_id):
    conn = get_connection()
    try:
        appt = conn.execute(
            "SELECT id, slot_id FROM appointments WHERE id = ? AND customer_id = ? AND status = 'confirmed'",
            (appointment_id, customer_id),
        ).fetchone()
        if appt is None:
            return _fail("appointment_not_found",
                         "No active appointment with that ID for this customer.")

        cur = conn.execute("UPDATE slots SET is_booked = 1 WHERE id = ? AND is_booked = 0",
                           (new_slot_id,))
        if cur.rowcount == 0:
            conn.rollback()
            return _fail("slot_unavailable", "The new slot is not available.")

        conn.execute("UPDATE slots SET is_booked = 0 WHERE id = ?", (appt["slot_id"],))
        conn.execute("UPDATE appointments SET slot_id = ? WHERE id = ?",
                     (new_slot_id, appointment_id))
        conn.commit()

        new_time = conn.execute("SELECT slot_time FROM slots WHERE id = ?",
                                (new_slot_id,)).fetchone()["slot_time"]
        return {"success": True, "appointment_id": appointment_id, "new_slot_time": new_time}
    except Exception as e:
        conn.rollback()
        return _fail("database_error", str(e))
    finally:
        conn.close()


def cancel_appointment(customer_id, appointment_id):
    conn = get_connection()
    try:
        appt = conn.execute(
            "SELECT id, slot_id FROM appointments WHERE id = ? AND customer_id = ? AND status = 'confirmed'",
            (appointment_id, customer_id),
        ).fetchone()
        if appt is None:
            return _fail("appointment_not_found",
                         "No active appointment with that ID for this customer.")

        conn.execute("UPDATE appointments SET status = 'cancelled' WHERE id = ?",
                     (appointment_id,))
        conn.execute("UPDATE slots SET is_booked = 0 WHERE id = ?", (appt["slot_id"],))
        conn.commit()
        return {"success": True, "appointment_id": appointment_id, "status": "cancelled"}
    except Exception as e:
        conn.rollback()
        return _fail("database_error", str(e))
    finally:
        conn.close()