import main


def login(client):
    response = client.post("/auth/login", json={
        "login_id": "test_teacher",
        "password": "Test-Teacher-Password-123!",
    })
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_teacher_can_generate_juz_exam_outside_saved_learning_range(client, monkeypatch):
    headers = login(client)
    student = client.post("/students", headers=headers, json={
        "student_code": "JUZ-EXAM-OUTSIDE-RANGE",
        "name": "Juz Exam Student",
    })
    assert student.status_code == 201
    student_id = student.json()["id"]

    saved = client.post(
        f"/students/{student_id}/challenge/ranges",
        headers=headers,
        json={"start_juz": 26, "end_juz": 27, "status": "Learning"},
    )
    assert saved.status_code == 201

    monkeypatch.setattr(main, "_juz_ayah_refs", lambda juz: [
        {"surah": 2, "surah_name": "Al-Baqarah", "ayah": n,
         "text": f"Juz {juz} Arabic ayah {n}"}
        for n in range(1, 21)
    ])

    response = client.post(
        f"/students/{student_id}/exam/generate",
        headers=headers,
        json={
            "date": "2026-12-31",
            "exam_type": "juz",
            "juz_no": 5,
            "question_count": 2,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["exam_type"] == "juz"
    assert len(body["questions"]) == 2
    assert all("Juz 5" in question["expected"] for question in body["questions"])


def test_teacher_can_generate_semester_exam_without_saved_learning_range(client, monkeypatch):
    headers = login(client)
    student = client.post("/students", headers=headers, json={
        "student_code": "SEMESTER-EXAM-NO-RANGE",
        "name": "Semester Exam Student",
    })
    assert student.status_code == 201
    student_id = student.json()["id"]

    monkeypatch.setattr(main, "_juz_ayah_refs", lambda juz: [
        {"surah": 2, "surah_name": "Al-Baqarah", "ayah": n,
         "text": f"Juz {juz} Arabic ayah {n}"}
        for n in range(1, 21)
    ])

    response = client.post(
        f"/students/{student_id}/exam/generate",
        headers=headers,
        json={
            "date": "2026-12-31",
            "exam_type": "semester",
            "start_juz": 3,
            "end_juz": 4,
            "question_count": 2,
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["exam_type"] == "semester"
    assert len(body["questions"]) == 2
    assert all("Juz 3" in q["expected"] or "Juz 4" in q["expected"] for q in body["questions"])
