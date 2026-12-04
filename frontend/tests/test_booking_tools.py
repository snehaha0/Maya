from datetime import datetime, timedelta
import os
import tempfile
from app import database
from app import booking_tools as tools


_original_db_path = database.DB_PATH
_test_db_dir = None


def setup_function():
    global _test_db_dir
    if _test_db_dir is not None:
        _test_db_dir.cleanup()
    _test_db_dir = tempfile.TemporaryDirectory()
    database.DB_PATH = os.path.join(_test_db_dir.name, "test.db")
    database.init_db()
    database.seed_db()


def teardown_function():
    global _test_db_dir
    database.DB_PATH = _original_db_path
    if _test_db_dir is not None:
        _test_db_dir.cleanup()
        _test_db_dir = None


def day(n):
    return (datetime.now() + timedelta(days=n)).strftime("%Y-%m-%d")


def riya():
    return tools.verify_customer("9876543210", "Riya Sharma")["customer_id"]


def aman():
    return tools.verify_customer("9123456780", "Aman Verma")["customer_id"]


def test_verify_wrong_name_fails():
    result = tools.verify_customer("9876543210", "Wrong Name")
    assert result["success"] is False


def test_book_then_double_book_fails():
    slot_id = tools.check_availability(day(2))["available_slots"][0]["slot_id"]
    first = tools.book_appointment(aman(), slot_id, "Cleaning")
    assert first["success"] is True
    second = tools.book_appointment(riya(), slot_id, "Cleaning")
    assert second["success"] is False
    assert second["reason"] == "slot_unavailable"


def test_cannot_cancel_someone_elses_booking():
    appt_id = tools.get_customer_appointments(riya())["appointments"][0]["appointment_id"]
    result = tools.cancel_appointment(aman(), appt_id)
    assert result["success"] is False


def test_reschedule_frees_old_slot():
    appt = tools.get_customer_appointments(riya())["appointments"][0]
    new_slot = tools.check_availability(day(3))["available_slots"][0]["slot_id"]
    result = tools.reschedule_appointment(riya(), appt["appointment_id"], new_slot)
    assert result["success"] is True
    free_times = [s["time"] for s in tools.check_availability(appt["slot_time"][:10])["available_slots"]]
    assert appt["slot_time"][11:] in free_times


def test_cancel_own_booking():
    appt_id = tools.get_customer_appointments(riya())["appointments"][0]["appointment_id"]
    result = tools.cancel_appointment(riya(), appt_id)
    assert result["success"] is True
    assert tools.get_customer_appointments(riya())["appointments"] == []
    