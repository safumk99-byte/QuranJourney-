from datetime import date

import main


def _student(db):
    student = main.Student(
        student_code="TARGET-001",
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
