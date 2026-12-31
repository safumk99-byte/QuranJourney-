from datetime import date

def login(client):
    response = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_daily_worship_register_bulk_save_and_monthly_conversion(client):
    headers = login(client)
    students = []
    for code, name in [("WOR-001", "Worship Student One"), ("WOR-002", "Worship Student Two")]:
        response = client.post("/students", headers=headers, json={
            "student_code": code, "name": name, "class_name": "Worship Class"
        })
        assert response.status_code == 201, response.text
        students.append(response.json())

    day = "2026-12-03"
    payload = {
        "worship_date": day,
        "class_name": "Worship Class",
        "records": [
            {"student_id": students[0]["id"], "subh_status": "present", "zuhr_status": "present", "asr_status": "present", "maghrib_status": "present", "isha_status": "present", "hadad": True, "tasbeeh": True},
            {"student_id": students[1]["id"], "subh_status": "present", "zuhr_status": "absent", "asr_status": "masbooq", "maghrib_status": "leave", "isha_status": "present", "hadad": False, "tasbeeh": True},
        ],
    }
    saved = client.put("/worship/daily", headers=headers, json=payload)
    assert saved.status_code == 200, saved.text
    assert saved.json()["saved_students"] == 2

    loaded = client.get(f"/worship/daily?date={day}&class_name=Worship%20Class", headers=headers)
    assert loaded.status_code == 200
    assert len(loaded.json()["students"]) == 2
    assert all(row["recorded"] for row in loaded.json()["students"])
    assert loaded.json()["students"][0]["subh_status"] == "present"
    assert loaded.json()["students"][1]["asr_status"] == "masbooq"

    # Re-saving the same date updates the existing records rather than duplicating them.
    payload["records"][0]["subh_status"] = "absent"
    updated = client.put("/worship/daily", headers=headers, json=payload)
    assert updated.status_code == 200
    check = client.get(f"/worship/daily?date={day}&class_name=Worship%20Class", headers=headers).json()
    assert check["students"][0]["subh_status"] == "absent"

    # Student one: 20/25 after the update (all except Subh); score is converted to 10.
    ranking = client.get("/points/monthly-ranking?year=2026&month=12", headers=headers)
    assert ranking.status_code == 200
    row = next(item for item in ranking.json() if item["student_id"] == students[0]["id"])
    assert row["worship_points"] == 8.0


def test_daily_worship_register_rejects_students_from_another_class(client):
    headers = login(client)
    student = client.post("/students", headers=headers, json={
        "student_code": "WOR-003", "name": "Other Class Student", "class_name": "Class B"
    }).json()
    response = client.put("/worship/daily", headers=headers, json={
        "worship_date": date(2026, 12, 4).isoformat(),
        "class_name": "Class A",
        "records": [{"student_id": student["id"], "subh_status": "present"}],
    })
    assert response.status_code == 422


def test_daily_worship_rejects_invalid_prayer_status(client):
    headers = login(client)
    student = client.post("/students", headers=headers, json={
        "student_code": "WOR-004", "name": "Invalid Status Student", "class_name": "Class A"
    }).json()
    response = client.put("/worship/daily", headers=headers, json={
        "worship_date": "2026-12-05", "class_name": "Class A",
        "records": [{"student_id": student["id"], "subh_status": "half"}],
    })
    assert response.status_code == 422



def test_monthly_worship_ignores_legacy_manual_worship_points(client):
    headers = login(client)
    student = client.post("/students", headers=headers, json={
        "student_code": "WOR-005", "name": "Manual Worship Must Be Ignored", "class_name": "Class A"
    }).json()
    saved = client.put("/students/" + str(student["id"]) + "/character-points", headers=headers, json={
        "year": 2026, "month": 12,
        "cleanliness_points": 8, "discipline_points": 9, "worship_points": 10,
    })
    assert saved.status_code == 200, saved.text

    ranking = client.get("/points/monthly-ranking?year=2026&month=12", headers=headers)
    assert ranking.status_code == 200
    row = next(item for item in ranking.json() if item["student_id"] == student["id"])
    assert row["worship_points"] == 0.0
