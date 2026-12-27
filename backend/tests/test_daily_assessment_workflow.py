from datetime import date

import main


def _login(client, login_id, password):
    response = client.post(
        "/auth/login",
        json={"login_id": login_id, "password": password},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_teacher_daily_assessment_is_persisted_and_visible_to_linked_parent(client):
    # Use only the disposable database created by tests/conftest.py.
    with main.SessionLocal() as db:
        teacher = db.query(main.User).filter_by(login_id="test_teacher").one()
        parent = db.query(main.User).filter_by(login_id="test_parent").one()
        unrelated_parent = main.User(
            login_id="unrelated_parent",
            password_hash=main.password_hash.hash("Test-Other-Parent-Password-123!"),
            role="parent",
        )
        student = main.Student(
            student_code="DAILY-MARK-E2E-001",
            name="Daily Assessment E2E Student",
            class_name="E2E Test Class",
        )
        db.add_all([unrelated_parent, student])
        db.flush()
        db.add(main.ParentStudent(parent_user_id=parent.id, student_id=student.id))
        db.commit()
        student_id = student.id

    teacher_headers = _login(client, "test_teacher", "Test-Teacher-Password-123!")
    parent_headers = _login(client, "test_parent", "Test-Parent-Password-123!")
    unrelated_headers = _login(client, "unrelated_parent", "Test-Other-Parent-Password-123!")

    payload = {
        "mark_date": date(2026, 12, 27).isoformat() + "T00:00:00",
        "points": 60,
        "s": 20,
        "ms": 20,
        "mu": 20,
        "remarks": "Automated isolated workflow test",
    }

    # A parent cannot create or change a teacher-owned assessment.
    denied_create = client.post(
        f"/students/{student_id}/marks",
        json=payload,
        headers=parent_headers,
    )
    assert denied_create.status_code == 403

    # The teacher creates the assessment through the same API used by student.js.
    created = client.post(
        f"/students/{student_id}/marks",
        json=payload,
        headers=teacher_headers,
    )
    assert created.status_code == 201, created.text
    saved = created.json()
    assert saved["student_id"] == student_id
    assert saved["points"] == 60
    assert (saved["s"], saved["ms"], saved["mu"]) == (20, 20, 20)

    # Verify the record is durable across independent GET requests and visible to
    # the linked parent history endpoint.
    teacher_history = client.get(
        f"/students/{student_id}/marks",
        headers=teacher_headers,
    )
    assert teacher_history.status_code == 200, teacher_history.text
    assert any(row["id"] == saved["id"] for row in teacher_history.json())

    parent_history = client.get(
        f"/students/{student_id}/marks",
        headers=parent_headers,
    )
    assert parent_history.status_code == 200, parent_history.text
    parent_rows = parent_history.json()
    assert len(parent_rows) == 1
    assert parent_rows[0] == {
        "id": saved["id"],
        "date": "2026-12-27",
        "points": 60,
        "s": 20,
        "ms": 20,
        "mu": 20,
        "remarks": "Automated isolated workflow test",
    }

    # Another parent's account must not be able to read this student's marks.
    unrelated_history = client.get(
        f"/students/{student_id}/marks",
        headers=unrelated_headers,
    )
    assert unrelated_history.status_code == 404

    # Confirm teacher deletion works and the parent history reflects the removal.
    deleted = client.delete(
        f"/students/{student_id}/marks/{saved['id']}",
        headers=teacher_headers,
    )
    assert deleted.status_code == 204
    assert client.get(
        f"/students/{student_id}/marks",
        headers=parent_headers,
    ).json() == []
