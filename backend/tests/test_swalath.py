from datetime import date


def login(client):
    response = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def create_student(client, headers, code, name, class_name="Morning Class"):
    response = client.post("/students", headers=headers, json={
        "student_code": code, "name": name, "class_name": class_name
    })
    assert response.status_code == 201, response.text
    return response.json()


def test_swalath_class_late_and_tasbeeh_calculate_each_late_minute(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-001", "Swalath One")
    two = create_student(client, headers, "SWL-002", "Swalath Two")
    saved = client.put("/swalath/settings", headers=headers, json={
        "class_name": "Morning Class", "class_late_time": "06:15", "tasbeeh_time": "06:30"
    })
    assert saved.status_code == 200, saved.text

    late = client.post("/swalath/session", headers=headers, json={
        "category": "class_late", "class_name": "Morning Class", "record_date": "2026-12-19",
        "students": [
            {"student_id": one["id"], "present": True, "arrival_time": "06:18"},
            {"student_id": two["id"], "present": True, "arrival_time": "06:20"},
        ],
    })
    assert late.status_code == 200, late.text
    rows = client.get("/swalath/records?category=class_late", headers=headers).json()
    assert {r["student_id"]: r["assigned_count"] for r in rows} == {one["id"]: 30, two["id"]: 50}

    tasbeeh = client.post("/swalath/session", headers=headers, json={
        "category": "tasbeeh", "class_name": "Morning Class", "record_date": "2026-12-19",
        "students": [
            {"student_id": one["id"], "present": True, "arrival_time": "06:32"},
            {"student_id": two["id"], "present": False, "arrival_time": "06:32"},
        ],
    })
    assert tasbeeh.status_code == 200, tasbeeh.text
    rows = client.get("/swalath/records?category=tasbeeh", headers=headers).json()
    assert rows[0]["assigned_count"] == 20
    assert rows[0]["late_minutes"] == 2


def test_swalath_jamaah_recitation_edit_and_delete(client):
    headers = login(client)
    student = create_student(client, headers, "SWL-003", "Jamaah Student")
    created = client.post("/swalath/records", headers=headers, json={
        "student_id": student["id"], "category": "jamaah", "record_date": date(2026, 12, 19).isoformat(),
        "description": "2 Masbooq rak'ahs", "jamaah_rakats": 2, "assigned_count": 100, "recited_count": 0,
    })
    assert created.status_code == 201, created.text
    record_id = created.json()["id"]

    recited = client.post(f"/swalath/records/{record_id}/recite", headers=headers, json={"count": 40})
    assert recited.status_code == 200
    assert recited.json()["remaining_count"] == 60
    listed = client.get("/swalath/records?category=jamaah", headers=headers).json()
    assert len(listed[0]["recitation_history"]) == 1
    assert listed[0]["recitation_history"][0]["count"] == 40

    updated = client.patch(f"/swalath/records/{record_id}", headers=headers, json={"assigned_count": 150, "jamaah_rakats": 3})
    assert updated.status_code == 200
    assert updated.json()["remaining_count"] == 110

    deleted = client.delete(f"/swalath/records/{record_id}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True


def test_swalath_rejects_cross_class_students(client):
    headers = login(client)
    student = create_student(client, headers, "SWL-004", "Other Class", "Class B")
    client.put("/swalath/settings", headers=headers, json={
        "class_name": "Class A", "class_late_time": "06:15", "tasbeeh_time": "06:15"
    })
    response = client.post("/swalath/session", headers=headers, json={
        "category": "class_late", "class_name": "Class A", "record_date": "2026-12-19",
        "students": [{"student_id": student["id"], "arrival_time": "06:20"}],
    })
    assert response.status_code == 422



def test_swalath_jamaah_server_enforces_fifty_per_rakath(client):
    headers = login(client)
    student = create_student(client, headers, "SWL-005", "Jamaah Formula Student")
    response = client.post("/swalath/records", headers=headers, json={
        "student_id": student["id"], "category": "jamaah",
        "record_date": "2026-12-19", "description": "2 Masbooq rak'ahs",
        "jamaah_rakats": 2, "assigned_count": 150, "recited_count": 0,
    })
    assert response.status_code == 422


def test_swalath_session_does_not_erase_already_recited_count(client):
    headers = login(client)
    student = create_student(client, headers, "SWL-006", "Preserved Recitation Student")
    client.put("/swalath/settings", headers=headers, json={
        "class_name": "Morning Class", "class_late_time": "06:15", "tasbeeh_time": "06:30"
    })
    created = client.post("/swalath/session", headers=headers, json={
        "category": "class_late", "class_name": "Morning Class", "record_date": "2026-12-19",
        "students": [{"student_id": student["id"], "arrival_time": "06:20"}],
    })
    assert created.status_code == 200
    record = client.get("/swalath/records?category=class_late", headers=headers).json()[0]
    recited = client.post(f"/swalath/records/{record['id']}/recite", headers=headers, json={"count": 20})
    assert recited.status_code == 200
    retry = client.post("/swalath/session", headers=headers, json={
        "category": "class_late", "class_name": "Morning Class", "record_date": "2026-12-19",
        "students": [{"student_id": student["id"], "arrival_time": "06:16"}],
    })
    assert retry.status_code == 409
    after = client.get("/swalath/records?category=class_late", headers=headers).json()[0]
    assert after["assigned_count"] == 50
    assert after["recited_count"] == 20


def test_swalath_session_saves_students_still_waiting_at_register_close(client):
    headers = login(client)
    arrived = create_student(client, headers, "SWL-007", "Arrived Student")
    waiting = create_student(client, headers, "SWL-008", "Waiting Student")
    client.put("/swalath/settings", headers=headers, json={
        "class_name": "Morning Class", "class_late_time": "06:15", "tasbeeh_time": "06:30"
    })
    response = client.post("/swalath/session", headers=headers, json={
        "category": "class_late", "class_name": "Morning Class", "record_date": "2026-12-19",
        "students": [
            {"student_id": arrived["id"], "present": True, "arrival_time": "06:18"},
            {"student_id": waiting["id"], "present": False, "arrival_time": "06:20"},
        ],
    })
    assert response.status_code == 200, response.text
    rows = client.get("/swalath/records?category=class_late", headers=headers).json()
    by_id = {row["student_id"]: row for row in rows}
    assert by_id[arrived["id"]]["assigned_count"] == 30
    assert by_id[arrived["id"]]["arrived"] is True
    assert by_id[waiting["id"]]["assigned_count"] == 50
    assert by_id[waiting["id"]]["arrived"] is False



def test_swalath_session_rejects_duplicate_even_when_nothing_was_recited(client):
    headers = login(client)
    student = create_student(client, headers, "SWL-009", "Duplicate Register Student")
    client.put("/swalath/settings", headers=headers, json={
        "class_name": "Morning Class", "class_late_time": "06:15", "tasbeeh_time": "06:30"
    })
    payload = {
        "category": "class_late", "class_name": "Morning Class", "record_date": "2026-12-19",
        "students": [{"student_id": student["id"], "present": True, "arrival_time": "06:20"}],
    }
    first = client.post("/swalath/session", headers=headers, json=payload)
    assert first.status_code == 200, first.text

    retry_payload = {
        **payload,
        "students": [{"student_id": student["id"], "present": True, "arrival_time": "06:17"}],
    }
    retry = client.post("/swalath/session", headers=headers, json=retry_payload)
    assert retry.status_code == 409, retry.text
    record = client.get("/swalath/records?category=class_late", headers=headers).json()[0]
    assert record["arrival_time"] == "06:20"
    assert record["assigned_count"] == 50



def test_swalath_absent_students_are_excluded_from_class_late_and_tasbeeh(client):
    headers = login(client)
    present = create_student(client, headers, "SWL-010", "Present Student")
    absent = create_student(client, headers, "SWL-011", "Absent Student")
    client.put("/swalath/settings", headers=headers, json={
        "class_name": "Morning Class", "class_late_time": "06:15", "tasbeeh_time": "06:30"
    })

    for category, arrival in (("class_late", "06:20"), ("tasbeeh", "06:35")):
        response = client.post("/swalath/session", headers=headers, json={
            "category": category, "class_name": "Morning Class", "record_date": "2026-12-20",
            "students": [
                {"student_id": present["id"], "present": True, "arrival_time": arrival},
                {"student_id": absent["id"], "present": False, "absent": True, "arrival_time": arrival},
            ],
        })
        assert response.status_code == 200, response.text
        rows = client.get(f"/swalath/records?category={category}", headers=headers).json()
        by_id = {row["student_id"]: row for row in rows}
        assert by_id[present["id"]]["assigned_count"] == 50
        assert by_id[present["id"]]["absent"] is False
        assert by_id[absent["id"]]["assigned_count"] == 0
        assert by_id[absent["id"]]["late_minutes"] == 0
        assert by_id[absent["id"]]["arrived"] is False
        assert by_id[absent["id"]]["absent"] is True


def test_swalath_common_counter_counts_for_all_students_and_shows_completion(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-020", "A One")
    two = create_student(client, headers, "SWL-021", "B Two")
    three = create_student(client, headers, "SWL-022", "C Three")
    for student, amount in ((one, 5), (two, 3), (three, 8)):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-19",
            "description": "Counter test", "assigned_count": amount, "recited_count": 0,
        })
        assert created.status_code == 201, created.text

    initial = client.get("/swalath/common-counter", headers=headers)
    assert initial.status_code == 200
    assert initial.json()["target_count"] == 8
    assert initial.json()["highest_student_remaining"] == 8
    assert initial.json()["remaining_count"] == 8

    first = client.post("/swalath/common-counter/count", headers=headers, json={"count": 3})
    assert first.status_code == 200, first.text
    by_name = {s["student_name"]: s for s in first.json()["students"]}
    assert by_name["B Two"]["completed"] is True
    assert by_name["A One"]["remaining_count"] == 2
    assert by_name["C Three"]["remaining_count"] == 5
    assert first.json()["remaining_count"] == 5
    assert first.json()["recited_count"] == 3

    second = client.post("/swalath/common-counter/count", headers=headers, json={"count": 5})
    assert second.status_code == 200, second.text
    assert second.json()["remaining_count"] == 0
    assert second.json()["recited_count"] == 8
    assert all(s["completed"] for s in second.json()["students"])

    too_many = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert too_many.status_code == 422


def test_swalath_shared_counter_minus_one_decrements_group_once_and_each_student_once(client):
    headers = login(client)
    students = [
        create_student(client, headers, "SWL-070", "Seventy Student"),
        create_student(client, headers, "SWL-040", "Forty Student"),
        create_student(client, headers, "SWL-060", "Sixty Student"),
    ]
    for student, amount in zip(students, (70, 40, 60)):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-24",
            "description": "One shared round test", "assigned_count": amount, "recited_count": 0,
        })
        assert created.status_code == 201, created.text

    initial = client.get("/swalath/common-counter", headers=headers)
    assert initial.status_code == 200
    assert initial.json()["remaining_count"] == 70

    clicked = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert clicked.status_code == 200, clicked.text
    assert clicked.json()["remaining_count"] == 69
    assert clicked.json()["recited_count"] == 1
    by_name = {student["student_name"]: student for student in clicked.json()["students"]}
    assert by_name["Seventy Student"]["remaining_count"] == 69
    assert by_name["Forty Student"]["remaining_count"] == 39
    assert by_name["Sixty Student"]["remaining_count"] == 59


def test_swalath_common_counter_minus_one_reverses_latest_shared_count(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-030", "Undo One")
    two = create_student(client, headers, "SWL-031", "Undo Two")
    for student, amount in ((one, 4), (two, 2)):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-19",
            "description": "Undo counter test", "assigned_count": amount, "recited_count": 0,
        })
        assert created.status_code == 201, created.text

    added = client.post("/swalath/common-counter/count", headers=headers, json={"count": 2})
    assert added.status_code == 200, added.text
    assert added.json()["remaining_count"] == 2
    assert added.json()["recited_count"] == 2
    undone = client.post("/swalath/common-counter/count", headers=headers, json={"count": -1})
    assert undone.status_code == 200, undone.text
    assert undone.json()["remaining_count"] == 3
    by_name = {s["student_name"]: s for s in undone.json()["students"]}
    assert by_name["Undo One"]["recited_count"] == 1
    assert by_name["Undo Two"]["recited_count"] == 1
    assert undone.json()["recited_count"] == 1

    zero = client.post("/swalath/common-counter/count", headers=headers, json={"count": -3})
    assert zero.status_code == 422

def test_swalath_common_counter_undo_does_not_restore_student_completed_before_latest_tick(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-032", "Long Target")
    two = create_student(client, headers, "SWL-035", "Short Target")
    for student, amount in ((one, 5), (two, 2)):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-20",
            "description": "Completion undo test", "assigned_count": amount, "recited_count": 0,
        })
        assert created.status_code == 201, created.text

    first_ticks = client.post("/swalath/common-counter/count", headers=headers, json={"count": 2})
    assert first_ticks.status_code == 200, first_ticks.text
    by_name = {s["student_name"]: s for s in first_ticks.json()["students"]}
    assert by_name["Short Target"]["completed"] is True
    assert by_name["Long Target"]["remaining_count"] == 3

    later_tick = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert later_tick.status_code == 200, later_tick.text
    by_name = {s["student_name"]: s for s in later_tick.json()["students"]}
    assert by_name["Short Target"]["completed"] is True
    assert by_name["Long Target"]["remaining_count"] == 2

    undone = client.post("/swalath/common-counter/count", headers=headers, json={"count": -1})
    assert undone.status_code == 200, undone.text
    by_name = {s["student_name"]: s for s in undone.json()["students"]}
    assert by_name["Short Target"]["remaining_count"] == 0
    assert by_name["Short Target"]["completed"] is True
    assert by_name["Long Target"]["remaining_count"] == 3
    assert undone.json()["remaining_count"] == 3
    assert undone.json()["recited_count"] == 2


def test_swalath_common_counter_includes_targets_added_mid_session(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-033", "Existing Target")
    two = create_student(client, headers, "SWL-034", "New Target")
    created = client.post("/swalath/records", headers=headers, json={
        "student_id": one["id"], "category": "manual", "record_date": "2026-12-20",
        "description": "Initial target", "assigned_count": 5, "recited_count": 0,
    })
    assert created.status_code == 201, created.text
    started = client.post("/swalath/common-counter/count", headers=headers, json={"count": 2})
    assert started.status_code == 200, started.text
    assert started.json()["remaining_count"] == 3

    added = client.post("/swalath/records", headers=headers, json={
        "student_id": two["id"], "category": "manual", "record_date": "2026-12-20",
        "description": "Added during shared session", "assigned_count": 4, "recited_count": 0,
    })
    assert added.status_code == 201, added.text
    refreshed = client.get("/swalath/common-counter", headers=headers)
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.json()["remaining_count"] == 4
    by_name = {s["student_name"]: s for s in refreshed.json()["students"]}
    assert by_name["Existing Target"]["remaining_count"] == 3
    assert by_name["New Target"]["remaining_count"] == 4

    next_tick = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert next_tick.status_code == 200, next_tick.text
    by_name = {s["student_name"]: s for s in next_tick.json()["students"]}
    assert by_name["Existing Target"]["remaining_count"] == 2
    assert by_name["New Target"]["remaining_count"] == 3
    assert next_tick.json()["remaining_count"] == 3


def test_swalath_common_counter_reset_clears_assigned_only_and_preserves_recitation_history(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-090", "Reset One")
    two = create_student(client, headers, "SWL-091", "Reset Two")
    record_ids = {}
    for student, amount in ((one, 5), (two, 3)):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-24",
            "description": "Reset preservation test", "assigned_count": amount, "recited_count": 0,
        })
        assert created.status_code == 201, created.text
        record_ids[student["id"]] = created.json()["id"]

    counted = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert counted.status_code == 200, counted.text
    before = client.get("/swalath/records", headers=headers).json()
    before_by_id = {row["id"]: row for row in before}
    assert before_by_id[record_ids[one["id"]]]["recited_count"] == 1
    assert before_by_id[record_ids[two["id"]]]["recited_count"] == 1

    reset = client.post("/swalath/common-counter/reset", headers=headers)
    assert reset.status_code == 200, reset.text
    assert reset.json()["reset_records"] == 2
    assert reset.json()["reset_students"] == 2
    assert reset.json()["recited_history_preserved"] is True

    after = client.get("/swalath/records", headers=headers).json()
    after_by_id = {row["id"]: row for row in after}
    for student in (one, two):
        row = after_by_id[record_ids[student["id"]]]
        assert row["assigned_count"] == 0
        assert row["recited_count"] == 1
        assert row["remaining_count"] == 0
        assert len(row["recitation_history"]) == 1

    counter = client.get("/swalath/common-counter", headers=headers).json()
    assert counter["target_count"] == 1
    assert counter["recited_count"] == 1
    assert counter["remaining_count"] == 0
    by_id = {student["student_id"]: student for student in counter["students"]}
    assert by_id[one["id"]]["assigned_count"] == 0
    assert by_id[one["id"]]["recited_count"] == 1
    assert by_id[two["id"]]["assigned_count"] == 0
    assert by_id[two["id"]]["recited_count"] == 1

    new_record = client.post("/swalath/records", headers=headers, json={
        "student_id": one["id"], "category": "manual", "record_date": "2026-12-24",
        "description": "New target after reset", "assigned_count": 2, "recited_count": 0,
    })
    assert new_record.status_code == 201, new_record.text
    next_count = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert next_count.status_code == 200, next_count.text
    assert next_count.json()["remaining_count"] == 1


def test_swalath_countdown_saves_only_arrived_students_and_applies_grace_window(client):
    headers = login(client)
    arrived_early = create_student(client, headers, "SWL-CD-01", "Countdown Early")
    arrived_late = create_student(client, headers, "SWL-CD-02", "Countdown Late")
    absent = create_student(client, headers, "SWL-CD-03", "Countdown Absent")

    response = client.post("/swalath/session", headers=headers, json={
        "category": "class_late",
        "class_name": "Morning Class",
        "record_date": "2026-12-24",
        "countdown_duration_minutes": 20,
        "arrival_grace_minutes": 5,
        "session_id": "countdown-grace-test",
        "students": [
            {"student_id": arrived_early["id"], "present": True, "arrival_time": "07:02", "late_minutes": 0},
            {"student_id": arrived_late["id"], "present": True, "arrival_time": "07:08", "late_minutes": 3},
        ],
    })
    assert response.status_code == 200, response.text
    assert response.json()["saved_students"] == 2

    rows = client.get("/swalath/records?category=class_late", headers=headers).json()
    by_id = {row["student_id"]: row for row in rows}
    assert by_id[arrived_early["id"]]["assigned_count"] == 0
    assert by_id[arrived_late["id"]]["assigned_count"] == 30
    assert absent["id"] not in by_id


def test_swalath_countdown_register_can_save_new_arrivals_without_overwriting_existing_records(client):
    headers = login(client)
    first = create_student(client, headers, "SWL-CD-04", "First Arrival")
    second = create_student(client, headers, "SWL-CD-05", "Later Arrival")
    payload = {
        "category": "class_late", "class_name": "Morning Class", "record_date": "2026-12-26",
        "countdown_duration_minutes": 20, "arrival_grace_minutes": 5,
        "session_id": "countdown-session-001",
        "students": [{"student_id": first["id"], "present": True, "arrival_time": "07:10", "late_minutes": 5}],
    }
    initial = client.post("/swalath/session", headers=headers, json=payload)
    assert initial.status_code == 200, initial.text
    assert initial.json()["saved_students"] == 1

    first_record = client.get("/swalath/records?category=class_late", headers=headers).json()[0]
    recited = client.post(f"/swalath/records/{first_record['id']}/recite", headers=headers, json={"count": 10})
    assert recited.status_code == 200

    later = client.post("/swalath/session", headers=headers, json={
        **payload,
        "students": [
            {"student_id": first["id"], "present": True, "arrival_time": "07:10", "late_minutes": 5},
            {"student_id": second["id"], "present": True, "arrival_time": "07:16", "late_minutes": 11},
        ],
    })
    assert later.status_code == 200, later.text
    assert later.json()["saved_students"] == 1
    assert later.json()["already_saved_students"] == 1

    rows = client.get("/swalath/records?category=class_late", headers=headers).json()
    by_id = {row["student_id"]: row for row in rows}
    assert by_id[first["id"]]["arrival_time"] == "07:10"
    assert by_id[first["id"]]["assigned_count"] == 50
    assert by_id[first["id"]]["recited_count"] == 10
    assert by_id[second["id"]]["arrival_time"] == "07:16"
    assert by_id[second["id"]]["assigned_count"] == 110

    retry = client.post("/swalath/session", headers=headers, json=payload)
    assert retry.status_code == 200, retry.text
    assert retry.json()["saved_students"] == 0
    assert retry.json()["already_saved_students"] == 1

    # A new Start creates a fresh session on the same date. The same student
    # may therefore receive a separate record without altering the old one.
    next_session = client.post("/swalath/session", headers=headers, json={
        **payload,
        "session_id": "countdown-session-002",
        "students": [{"student_id": first["id"], "present": True, "arrival_time": "07:25", "late_minutes": 20}],
    })
    assert next_session.status_code == 200, next_session.text
    assert next_session.json()["saved_students"] == 1
    assert next_session.json()["already_saved_students"] == 0
    rows = client.get("/swalath/records?category=class_late", headers=headers).json()
    first_student_rows = [row for row in rows if row["student_id"] == first["id"]]
    assert len(first_student_rows) == 2
    assert {row["arrival_time"] for row in first_student_rows} == {"07:10", "07:25"}
    assert any(row["recited_count"] == 10 and row["assigned_count"] == 50 for row in first_student_rows)


def test_swalath_common_counter_only_decrements_selected_participants(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-SELECT-01", "Selected One")
    two = create_student(client, headers, "SWL-SELECT-02", "Not Selected Two")
    three = create_student(client, headers, "SWL-SELECT-03", "Selected Three")
    for student, amount in ((one, 5), (two, 9), (three, 4)):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-26",
            "description": "Participant selection test", "assigned_count": amount, "recited_count": 0,
        })
        assert created.status_code == 201, created.text

    response = client.post("/swalath/common-counter/count", headers=headers, json={
        "count": 1, "student_ids": [one["id"], three["id"]]
    })
    assert response.status_code == 200, response.text
    by_id = {item["student_id"]: item for item in response.json()["students"]}
    assert by_id[one["id"]]["remaining_count"] == 4
    assert by_id[two["id"]]["remaining_count"] == 9
    assert by_id[three["id"]]["remaining_count"] == 3

    invalid = client.post("/swalath/common-counter/count", headers=headers, json={
        "count": 1, "student_ids": [999999]
    })
    assert invalid.status_code == 422


def test_swalath_common_counter_defaults_to_all_students_when_selection_omitted(client):
    headers = login(client)
    one = create_student(client, headers, "SWL-ALL-01", "Default All One")
    two = create_student(client, headers, "SWL-ALL-02", "Default All Two")
    for student in (one, two):
        created = client.post("/swalath/records", headers=headers, json={
            "student_id": student["id"], "category": "manual", "record_date": "2026-12-26",
            "description": "Legacy all-student compatibility", "assigned_count": 2, "recited_count": 0,
        })
        assert created.status_code == 201, created.text
    response = client.post("/swalath/common-counter/count", headers=headers, json={"count": 1})
    assert response.status_code == 200, response.text
    assert all(item["remaining_count"] == 1 for item in response.json()["students"])
