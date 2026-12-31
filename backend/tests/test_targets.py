from datetime import date

import main


def _student(db, student_code="TARGET-001"):
    student = main.Student(
        student_code=student_code,
        name="Target Test Student",
        class_name="Hifz A",
        total_pages=604,
        completed_pages=0,
        journey_start_date=date(2026, 11, 1),
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    return student


def test_weekly_target_excludes_friday_and_no_class_days(client):
    with main.SessionLocal() as db:
        student = _student(db)
        db.add_all([
            main.CalendarHoliday(holiday_date=date(2026, 11, 10), reason="Class holiday", class_name="Hifz A"),
            main.CalendarHoliday(holiday_date=date(2026, 11, 13), reason="Friday closure"),
            main.CalendarHoliday(holiday_date=date(2026, 11, 11), reason="Other class", class_name="Hifz B"),
        ])
        db.commit()

        result = main._target_period(
            student, "week", date(2026, 11, 11),
            db.query(main.CalendarHoliday).all(), db,
        )

        # Nov 7–12 has six calendar days, minus Tuesday's No Class Day.
        # Friday is outside the weekly period and is never a working day.
        assert result["total_working_days"] == 5
        assert result["no_class_days"] == 1
        assert result["target"] == round(result["base_target"] + result["carry_in"], 2)


def test_monthly_target_excludes_fridays_and_all_applicable_no_class_days(client):
    with main.SessionLocal() as db:
        student = _student(db)
        db.add_all([
            main.CalendarHoliday(holiday_date=date(2026, 11, 3), reason="Global closure"),
            main.CalendarHoliday(holiday_date=date(2026, 11, 10), reason="Class closure", class_name="Hifz A"),
            main.CalendarHoliday(holiday_date=date(2026, 11, 13), reason="Friday closure"),
            main.CalendarHoliday(holiday_date=date(2026, 11, 11), reason="Other class", class_name="Hifz B"),
        ])
        db.commit()

        result = main._target_period(
            student, "month", date(2026, 11, 11),
            db.query(main.CalendarHoliday).all(), db,
        )

        # Reset starts Nov 2: 25 Saturday–Thursday dates remain in Nov.
        # Two applicable non-Friday No Class Days are excluded; the Friday
        # holiday is not double-counted and the other-class holiday is ignored.
        assert result["total_working_days"] == 23
        assert result["no_class_days"] == 2
        assert result["target"] == round(result["base_target"] + result["carry_in"], 2)



def test_individual_target_pause_excludes_days_and_preserves_reading_progress(client):
    with main.SessionLocal() as db:
        student = _student(db)
        other_student = main.Student(
            student_code="TARGET-002",
            name="Unaffected Student",
            class_name="Hifz A",
            total_pages=604,
            completed_pages=0,
            journey_start_date=date(2026, 11, 1),
        )
        db.add(other_student)
        db.flush()
        db.add(main.TargetPause(
            student_id=student.id,
            start_date=date(2026, 11, 10),
            end_date=date(2026, 11, 11),
            reason="Extended class break",
        ))
        db.add(main.ReadingEntry(
            student_id=student.id,
            entry_date=date(2026, 11, 10),
            pages="1",
        ))
        db.commit()

        holidays = db.query(main.CalendarHoliday).all()
        paused = main._target_period(student, "week", date(2026, 11, 11), holidays, db)
        unaffected = main._target_period(other_student, "week", date(2026, 11, 11), holidays, db)

        assert paused["total_working_days"] == 4
        assert paused["paused_days"] == 2
        assert paused["completed"] == 1
        assert paused["no_class_days"] == 0
        assert unaffected["total_working_days"] == 6
        assert unaffected["paused_days"] == 0


def test_open_target_pause_is_excluded_through_calculation_date(client):
    with main.SessionLocal() as db:
        student = _student(db)
        db.add(main.TargetPause(
            student_id=student.id,
            start_date=date(2026, 11, 10),
            end_date=None,
            reason="Student on break",
        ))
        db.commit()

        result = main._target_period(student, "month", date(2026, 11, 11), [], db)

        assert result["paused_days"] == 18
        assert result["total_working_days"] == 7


def test_no_class_day_exclusion_only_affects_selected_student(client):
    with main.SessionLocal() as db:
        excluded = _student(db)
        included = main.Student(
            student_code="TARGET-EXCLUDED-002",
            name="Normally Affected Student",
            class_name="Hifz A",
            total_pages=604,
            completed_pages=0,
            journey_start_date=date(2026, 11, 1),
        )
        db.add(included)
        db.flush()
        db.add(main.CalendarHoliday(
            holiday_date=date(2026, 11, 10),
            reason="Class holiday",
            class_name="Hifz A",
            exclusions=[main.CalendarHolidayExclusion(student_id=excluded.id)],
        ))
        db.commit()

        holidays = db.query(main.CalendarHoliday).all()
        excluded_result = main._target_period(excluded, "week", date(2026, 11, 11), holidays, db)
        included_result = main._target_period(included, "week", date(2026, 11, 11), holidays, db)

        assert excluded_result["total_working_days"] == 6
        assert excluded_result["no_class_days"] == 0
        assert included_result["total_working_days"] == 5
        assert included_result["no_class_days"] == 1


def test_class_target_pause_excludes_selected_students(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    with main.SessionLocal() as db:
        first = _student(db)
        first_id = first.id
        excepted = main.Student(student_code="TARGET-EXCEPT-002", name="Except Student", class_name="Hifz A", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        third = main.Student(student_code="TARGET-003", name="Third Student", class_name="Hifz A", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        other_class = main.Student(student_code="TARGET-OTHER-004", name="Other Class Student", class_name="Hifz B", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        db.add_all([excepted, third, other_class])
        db.commit()
        excepted_id, third_id, other_id = excepted.id, third.id, other_class.id
    response = client.post("/targets/classes/pause", headers=headers, json={
        "class_name": "Hifz A", "except_student_ids": [excepted_id],
        "start_date": "2026-11-10", "reason": "Class break"
    })
    assert response.status_code == 200, response.text
    assert response.json()["paused_count"] == 2
    assert response.json()["except_count"] == 1
    with main.SessionLocal() as db:
        paused_ids = {row.student_id for row in db.query(main.TargetPause).all()}
        assert first_id in paused_ids
        assert third_id in paused_ids
        assert excepted_id not in paused_ids
        assert other_id not in paused_ids


def test_class_target_pause_rejects_except_student_from_another_class(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    with main.SessionLocal() as db:
        _student(db)
        other = main.Student(student_code="TARGET-OTHER-005", name="Other Class Student", class_name="Hifz B", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        db.add(other)
        db.commit()
        other_id = other.id
    response = client.post("/targets/classes/pause", headers=headers, json={
        "class_name": "Hifz A", "except_student_ids": [other_id], "reason": "Class break"
    })
    assert response.status_code == 422



def test_pause_all_targets_pauses_every_active_class_student_and_skips_existing_pause(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    today = main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date()
    with main.SessionLocal() as db:
        first = _student(db)
        second = main.Student(student_code="TARGET-PAUSE-ALL-002", name="Second Student", class_name="Hifz A", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        third = main.Student(student_code="TARGET-PAUSE-ALL-003", name="Already Paused Student", class_name="Hifz A", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        db.add_all([second, third])
        db.flush()
        db.add(main.TargetPause(student_id=third.id, start_date=today - main.timedelta(days=2), reason="Existing pause"))
        db.commit()
        first_id, second_id, third_id = first.id, second.id, third.id

    response = client.post("/targets/classes/pause-all", headers=headers, json={
        "class_name": "Hifz A", "start_date": today.isoformat(), "reason": "Whole class break"
    })
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["paused_count"] == 2
    assert payload["skipped_count"] == 1
    with main.SessionLocal() as db:
        active_ids = {row.student_id for row in db.query(main.TargetPause).filter(main.TargetPause.end_date.is_(None)).all()}
        assert active_ids == {first_id, second_id, third_id}


def test_resume_all_targets_resumes_class_pauses_and_skips_same_day_start(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    today = main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date()
    with main.SessionLocal() as db:
        first = _student(db)
        second = main.Student(student_code="TARGET-RESUME-ALL-002", name="Second Student", class_name="Hifz A", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        third = main.Student(student_code="TARGET-RESUME-ALL-003", name="Started Today Student", class_name="Hifz A", total_pages=604, completed_pages=0, journey_start_date=date(2026, 11, 1))
        db.add_all([second, third])
        db.flush()
        db.add_all([
            main.TargetPause(student_id=first.id, start_date=today - main.timedelta(days=3), reason="Class break"),
            main.TargetPause(student_id=second.id, start_date=today - main.timedelta(days=1), reason="Class break"),
            main.TargetPause(student_id=third.id, start_date=today, reason="Started today"),
        ])
        db.commit()
        first_id, second_id, third_id = first.id, second.id, third.id

    response = client.post("/targets/classes/resume-all", headers=headers, json={
        "class_name": "Hifz A", "resume_date": today.isoformat()
    })
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["resumed_count"] == 2
    assert payload["skipped_count"] == 1
    with main.SessionLocal() as db:
        rows = db.query(main.TargetPause).all()
        by_student = {row.student_id: row for row in rows}
        assert by_student[first_id].end_date == today - main.timedelta(days=1)
        assert by_student[second_id].end_date == today - main.timedelta(days=1)
        assert by_student[third_id].end_date is None

def test_class_target_reset_supports_exceptions_and_preserves_student_progress(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    with main.SessionLocal() as db:
        first = _student(db, student_code="TARGET-RESET-1")
        second = _student(db, student_code="TARGET-RESET-2")
        third = _student(db, student_code="TARGET-RESET-3")
        class_name = first.class_name
        second.class_name = class_name
        third.class_name = class_name
        first_id, second_id, third_id = first.id, second.id, third.id
        before = {sid: (db.get(main.Student, sid).completed_pages, db.get(main.Student, sid).current_juz) for sid in (first_id, second_id, third_id)}
        db.add(main.ReadingEntry(student_id=first_id, entry_date=main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date(), pages="2"))
        db.commit()
    response = client.post("/targets/classes/reset", headers=headers, json={"class_name": class_name, "except_student_ids": [second_id]})
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["reset_count"] == 2
    assert payload["except_count"] == 1
    with main.SessionLocal() as db:
        rows = db.query(main.TargetReset).filter(main.TargetReset.batch_id == payload["batch_id"]).all()
        assert {row.student_id for row in rows} == {first_id, third_id}
        assert all(row.action_type == "class" and row.actor_user_id is not None for row in rows)
        assert db.query(main.ReadingEntry).filter_by(student_id=first_id).count() == 1
        for sid in (first_id, second_id, third_id):
            student = db.get(main.Student, sid)
            assert (student.completed_pages, student.current_juz) == before[sid]
    history = client.get("/targets/resets", headers=headers)
    assert history.status_code == 200
    assert len([row for row in history.json() if row["batch_id"] == payload["batch_id"]]) == 2


def test_reset_rejects_future_date_and_exception_outside_class(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    with main.SessionLocal() as db:
        student = _student(db, student_code="TARGET-RESET-4")
        class_name = student.class_name
        other = _student(db, student_code="TARGET-RESET-5")
        other.class_name = "Different class"
        other_id = other.id
        db.commit()
    future = (main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date() + main.timedelta(days=1)).isoformat()
    assert client.post("/targets/students/"+str(student.id)+"/reset", headers=headers, json={"reset_date": future}).status_code == 422
    response = client.post("/targets/classes/reset", headers=headers, json={"class_name": class_name, "except_student_ids": [other_id]})
    assert response.status_code == 422


def test_individual_target_reset_starts_weekly_and_monthly_progress_from_zero(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    with main.SessionLocal() as db:
        student = _student(db)
        student_id = student.id
        db.add_all([
            main.ReadingEntry(student_id=student_id, entry_date=date(2026, 11, 9), pages="5"),
            main.ReadingEntry(student_id=student_id, entry_date=date(2026, 11, 11), pages="2"),
            main.ReadingEntry(student_id=student_id, entry_date=main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date(), pages="3"),
        ])
        db.commit()

    response = client.post(f"/targets/students/{student_id}/reset", headers=headers)
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["student_id"] == student_id
    assert payload["reset_date"] == main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date().isoformat()

    with main.SessionLocal() as db:
        reset = db.query(main.TargetReset).filter_by(student_id=student_id).one()
        assert reset.reset_date == date.fromisoformat(payload["reset_date"])
        # A reset never deletes or edits the Quran reading history.
        assert db.query(main.ReadingEntry).filter_by(student_id=student_id).count() == 3
        today = reset.reset_date
        holidays = []
        weekly = main._target_period(db.get(main.Student, student_id), "week", today, holidays, db)
        monthly = main._target_period(db.get(main.Student, student_id), "month", today, holidays, db)
        assert weekly["carry_in"] == 0
        assert monthly["carry_in"] == 0
        # Reading recorded on the reset date is included in the fresh targets.
        assert weekly["completed"] == 3
        assert monthly["completed"] == 3



def test_target_three_year_pace_uses_deduplicated_actual_completed_pages(client):
    with main.SessionLocal() as db:
        student = _student(db)
        # Repeated Ayah coverage must not be treated as two completed pages.
        db.add_all([
            main.ReadingEntry(
                student_id=student.id, entry_date=date(2026, 11, 9), pages="1",
                start_surah=1, start_ayah=1, end_surah=1, end_ayah=7,
            ),
            main.ReadingEntry(
                student_id=student.id, entry_date=date(2026, 11, 10), pages="1",
                start_surah=1, start_ayah=1, end_surah=1, end_ayah=7,
            ),
        ])
        db.commit()
        entries = db.query(main.ReadingEntry).filter_by(student_id=student.id).all()
        actual = main._actual_completed_pages_from_entries(entries, student.completed_pages)
        today = date(2026, 11, 11)
        target_date = date(2029, 11, 1)
        required_daily = (student.total_pages - actual) / (target_date - today).days
        result = main._target_period(student, "week", today, [], db)
        assert actual < 2
        assert result["completed"] == actual
        assert result["base_target"] == round(required_daily * result["total_working_days"], 2)



def test_class_target_reset_clears_weekly_and_monthly_carry_forward(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    with main.SessionLocal() as db:
        student = _student(db, student_code="TARGET-CLASS-RESET-SUMMARY")
        today = main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date()
        # Existing historical entries establish progress before the reset.
        db.add_all([
            main.ReadingEntry(student_id=student.id, entry_date=today - main.timedelta(days=8), pages="4"),
            main.ReadingEntry(student_id=student.id, entry_date=today - main.timedelta(days=2), pages="2"),
        ])
        db.commit()
        student_id = student.id
        class_name = student.class_name

    response = client.post("/targets/classes/reset", headers=headers, json={"class_name": class_name})
    assert response.status_code == 200, response.text

    with main.SessionLocal() as db:
        reset = db.query(main.TargetReset).filter_by(student_id=student_id).order_by(main.TargetReset.id.desc()).first()
        assert reset is not None
        assert reset.reset_date == today
        student = db.get(main.Student, student_id)
        weekly = main._target_period(student, "week", today, [], db)
        monthly = main._target_period(student, "month", today, [], db)
        assert weekly["carry_in"] == 0
        assert monthly["carry_in"] == 0
        # Historical entries remain stored, but pre-reset pages are not counted
        # in the new weekly/monthly progress window.
        assert db.query(main.ReadingEntry).filter_by(student_id=student_id).count() == 2
        assert weekly["completed"] == 0
        assert monthly["completed"] == 0



def test_reset_all_students_resets_every_active_class_and_preserves_history(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    today = main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date()
    with main.SessionLocal() as db:
        first = _student(db, student_code="TARGET-RESET-ALL-1")
        second = _student(db, student_code="TARGET-RESET-ALL-2")
        second.class_name = "Another class"
        inactive = _student(db, student_code="TARGET-RESET-ALL-3")
        inactive.is_active = False
        db.add(main.ReadingEntry(student_id=first.id, entry_date=today - main.timedelta(days=1), pages="2"))
        ids = {first.id, second.id}
        first_id = first.id
        inactive_id = inactive.id
        db.commit()

    response = client.post("/targets/classes/reset", headers=headers, json={
        "class_name": "All students", "except_student_ids": [], "reset_date": today.isoformat()
    })
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["reset_count"] == 2
    with main.SessionLocal() as db:
        rows = db.query(main.TargetReset).filter_by(batch_id=payload["batch_id"]).all()
        assert {row.student_id for row in rows} == ids
        assert all(row.reset_date == today for row in rows)
        assert db.query(main.TargetReset).filter_by(student_id=inactive_id).count() == 0
        assert db.query(main.ReadingEntry).filter_by(student_id=first_id).count() == 1



def test_reset_all_students_supports_exclusions_and_audits_actual_classes(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    today = main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date()
    with main.SessionLocal() as db:
        first = _student(db, student_code="TARGET-RESET-ALL-EX-1")
        second = _student(db, student_code="TARGET-RESET-ALL-EX-2")
        second.class_name = "Hifz B"
        excluded = _student(db, student_code="TARGET-RESET-ALL-EX-3")
        excluded.class_name = "Hifz C"
        excluded_id = excluded.id
        db.commit()
        expected_classes = {first.id: "Hifz A", second.id: "Hifz B"}

    response = client.post("/targets/classes/reset", headers=headers, json={
        "class_name": "All students",
        "except_student_ids": [excluded_id],
        "reset_date": today.isoformat(),
    })
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["reset_count"] == 2
    assert payload["except_count"] == 1
    with main.SessionLocal() as db:
        rows = db.query(main.TargetReset).filter_by(batch_id=payload["batch_id"]).all()
        assert {row.student_id: row.class_name for row in rows} == expected_classes
        assert db.query(main.TargetReset).filter_by(student_id=excluded_id).count() == 0


def test_reset_all_students_rejects_future_date_and_empty_active_scope(client):
    token = client.post("/auth/login", json={"login_id": "test_teacher", "password": "Test-Teacher-Password-123!"}).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    today = main.datetime.now(main.ZoneInfo("Asia/Kolkata")).date()
    future = (today + main.timedelta(days=1)).isoformat()
    with main.SessionLocal() as db:
        _student(db, student_code="TARGET-RESET-ALL-FUTURE")
    future_response = client.post("/targets/classes/reset", headers=headers, json={
        "class_name": "All students", "except_student_ids": [], "reset_date": future
    })
    assert future_response.status_code == 422

    with main.SessionLocal() as db:
        for student in db.query(main.Student).filter(main.Student.student_code == "TARGET-RESET-ALL-FUTURE"):
            student.is_active = False
        db.commit()
    empty_response = client.post("/targets/classes/reset", headers=headers, json={
        "class_name": "All students", "except_student_ids": [], "reset_date": today.isoformat()
    })
    assert empty_response.status_code == 404


def test_reset_all_students_requires_teacher_authentication(client):
    response = client.post("/targets/classes/reset", json={
        "class_name": "All students", "except_student_ids": []
    })
    assert response.status_code in (401, 403)
