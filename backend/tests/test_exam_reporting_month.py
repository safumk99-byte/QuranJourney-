def login(client):
    response = client.post("/auth/login", json={
        "login_id": "test_teacher",
        "password": "Test-Teacher-Password-123!",
    })
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_monthly_ranking_uses_assigned_exam_month_not_exam_date(client):
    headers = login(client)
    created = client.post("/students", headers=headers, json={
        "student_code": "EXAM-PERIOD-001",
        "name": "Exam Period Student",
        "class_name": "Class 1",
    })
    assert created.status_code == 201, created.text
    student_id = created.json()["id"]

    def save_exam(exam_date, report_month, marks):
        response = client.put(
            f"/students/{student_id}/exam/sessions/{exam_date}",
            headers=headers,
            json={
                "date": exam_date,
                "exam_type": "monthly",
                "year": 2026,
                "month": report_month,
                "confirmed": True,
                "questions": [{
                    "text": "Monthly exam question",
                    "max_marks": 50,
                    "awarded_marks": marks,
                }],
            },
        )
        assert response.status_code == 200, response.text
        return response.json()

    october_exam = save_exam("2026-11-03", 10, 18)
    november_exam = save_exam("2026-11-25", 11, 27)
    assert october_exam["report_month"] == 10
    assert november_exam["report_month"] == 11

    october = client.get("/points/monthly-ranking?year=2026&month=10", headers=headers)
    november = client.get("/points/monthly-ranking?year=2026&month=11", headers=headers)
    assert october.status_code == 200, october.text
    assert november.status_code == 200, november.text
    october_row = next(row for row in october.json() if row["student_id"] == student_id)
    november_row = next(row for row in november.json() if row["student_id"] == student_id)
    assert october_row["pareeksha"] == 18
    assert november_row["pareeksha"] == 27


def test_editing_exam_can_reassign_its_monthly_ranking_period(client):
    headers = login(client)
    created = client.post("/students", headers=headers, json={
        "student_code": "EXAM-EDIT-PERIOD-001",
        "name": "Exam Period Edit Student",
        "class_name": "Class 1",
    })
    assert created.status_code == 201, created.text
    student_id = created.json()["id"]

    first = client.put(
        f"/students/{student_id}/exam/sessions/2026-11-08",
        headers=headers,
        json={
            "date": "2026-11-08", "exam_type": "monthly",
            "year": 2026, "month": 11, "confirmed": True,
            "questions": [{"text": "Question", "max_marks": 50, "awarded_marks": 22}],
        },
    )
    assert first.status_code == 200, first.text
    session_id = first.json()["id"]

    corrected = client.put(
        f"/students/{student_id}/exam/sessions/2026-11-08",
        headers=headers,
        json={
            "date": "2026-11-08", "exam_type": "monthly",
            "year": 2026, "month": 10, "confirmed": True,
            "allow_confirmed_edit": True, "session_id": session_id,
            "questions": [{"text": "Question", "max_marks": 50, "awarded_marks": 22}],
        },
    )
    assert corrected.status_code == 200, corrected.text
    assert corrected.json()["report_month"] == 10

    october = client.get("/points/monthly-ranking?year=2026&month=10", headers=headers)
    november = client.get("/points/monthly-ranking?year=2026&month=11", headers=headers)
    october_row = next(row for row in october.json() if row["student_id"] == student_id)
    november_row = next(row for row in november.json() if row["student_id"] == student_id)
    assert october_row["pareeksha"] == 22
    assert november_row["pareeksha"] == 0
