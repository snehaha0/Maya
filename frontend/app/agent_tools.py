from app import booking_tools as bt

# Filled in ONLY by verify_identity, never by the AI directly
session = {"customer_id": None, "customer_name": None, "failed_attempts": 0}


def _not_verified():
    return {"success": False, "reason": "not_verified",
            "message": "The caller must be verified first."}


def _needs_confirmation():
    return {"success": False, "reason": "confirmation_required",
            "message": "Read the details back and get a clear yes from the caller first."}


def verify_identity(full_name: str, phone: str) -> dict:
    """Verify the caller using their full name and the phone number registered
    with the clinic. Required before listing, booking, rescheduling or cancelling."""
    result = bt.verify_customer(phone, full_name)
    if result["success"]:
        session["customer_id"] = result["customer_id"]
        session["customer_name"] = result["name"]
        session["failed_attempts"] = 0
        return {"success": True, "message": f"Verified: {result['name']}."}
    session["customer_id"] = None
    session["failed_attempts"] += 1
    result["failed_attempts"] = session["failed_attempts"]
    return result


def check_slots(date: str) -> dict:
    """List free appointment slots on a date. date must be in YYYY-MM-DD format."""
    return bt.check_availability(date)


def list_my_appointments() -> dict:
    """List the verified caller's upcoming appointments, with appointment IDs."""
    if session["customer_id"] is None:
        return _not_verified()
    return bt.get_customer_appointments(session["customer_id"])


def book_slot(slot_id: int, service: str, caller_confirmed: bool) -> dict:
    """Book a free slot for the verified caller. slot_id comes from check_slots.
    Set caller_confirmed=True only after the caller clearly said yes."""
    if session["customer_id"] is None:
        return _not_verified()
    if not caller_confirmed:
        return _needs_confirmation()
    return bt.book_appointment(session["customer_id"], slot_id, service)


def reschedule_booking(appointment_id: int, new_slot_id: int, caller_confirmed: bool) -> dict:
    """Move an existing appointment of the verified caller to a new free slot.
    Set caller_confirmed=True only after the caller clearly said yes."""
    if session["customer_id"] is None:
        return _not_verified()
    if not caller_confirmed:
        return _needs_confirmation()
    return bt.reschedule_appointment(session["customer_id"], appointment_id, new_slot_id)


def cancel_booking(appointment_id: int, caller_confirmed: bool) -> dict:
    """Cancel an appointment of the verified caller.
    Set caller_confirmed=True only after the caller clearly said yes."""
    if session["customer_id"] is None:
        return _not_verified()
    if not caller_confirmed:
        return _needs_confirmation()
    return bt.cancel_appointment(session["customer_id"], appointment_id)
def reset_session():
    session["customer_id"] = None
    session["customer_name"] = None
    session["failed_attempts"] = 0