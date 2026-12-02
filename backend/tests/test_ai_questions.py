import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.question import Question, QuestionSource, QuestionStatus
from app.schemas.ai import AiQuestionGenerateRequest, DifficultyDistribution
from app.services.ai_question_service import BackendQuestionValidator, GeminiQuestionGenerator, clean_math_notation


def test_validator_valid_question():
    q_data = {
        "question_text": "Tìm x biết: x + 10 = 25",
        "difficulty": "EASY",
        "explanation": "x = 25 - 10 = 15. Chọn A.",
        "options": [
            {"key": "A", "text": "x = 15", "is_correct": True},
            {"key": "B", "text": "x = 20", "is_correct": False},
            {"key": "C", "text": "x = 35", "is_correct": False},
            {"key": "D", "text": "x = 5", "is_correct": False},
        ],
    }
    is_valid, errors = BackendQuestionValidator.validate_question(q_data)
    assert is_valid is True
    assert len(errors) == 0


def test_validator_invalid_options_count():
    q_data = {
        "question_text": "Câu hỏi lỗi số phương án",
        "difficulty": "MEDIUM",
        "explanation": "Giải thích",
        "options": [
            {"key": "A", "text": "Phương án 1", "is_correct": True},
            {"key": "B", "text": "Phương án 2", "is_correct": False},
        ],
    }
    is_valid, errors = BackendQuestionValidator.validate_question(q_data)
    assert is_valid is False
    assert any("chính xác 4 phương án" in e for e in errors)


def test_validator_multiple_correct_answers():
    q_data = {
        "question_text": "Câu hỏi lỗi 2 đáp án đúng",
        "difficulty": "MEDIUM",
        "explanation": "Giải thích",
        "options": [
            {"key": "A", "text": "Phương án A", "is_correct": True},
            {"key": "B", "text": "Phương án B", "is_correct": True},
            {"key": "C", "text": "Phương án C", "is_correct": False},
            {"key": "D", "text": "Phương án D", "is_correct": False},
        ],
    }
    is_valid, errors = BackendQuestionValidator.validate_question(q_data)
    assert is_valid is False
    assert any("duy nhất 1 đáp án đúng" in e for e in errors)


def test_validator_duplicate_options():
    q_data = {
        "question_text": "Câu hỏi trùng lặp nội dung",
        "difficulty": "EASY",
        "explanation": "Giải thích",
        "options": [
            {"key": "A", "text": "Giống nhau", "is_correct": True},
            {"key": "B", "text": "Giống nhau", "is_correct": False},
            {"key": "C", "text": "Khác 1", "is_correct": False},
            {"key": "D", "text": "Khác 2", "is_correct": False},
        ],
    }
    is_valid, errors = BackendQuestionValidator.validate_question(q_data)
    assert is_valid is False
    assert any("Trùng lặp nội dung" in e for e in errors)


def test_generator_fallback(db: Session, teacher_user):
    req = AiQuestionGenerateRequest(
        subject="Toán",
        grade=5,
        count=3,
        difficulty_distribution=DifficultyDistribution(easy=33, medium=34, hard=33),
        use_web_context=True,
        save_as_draft=True,
    )
    res = GeminiQuestionGenerator.generate_questions(
        db=db,
        req=req,
        user_id=teacher_user.id,
    )

    assert res.total_generated == 3
    assert res.valid_count == 3
    assert res.saved_count == 3
    assert len(res.questions) == 3

    # Verify questions saved to DB
    saved_qs = (
        db.query(Question)
        .filter(Question.source == QuestionSource.AI_GENERATED)
        .all()
    )
    assert len(saved_qs) >= 3
    for q in saved_qs:
        assert q.status == QuestionStatus.REVIEW
        assert len(q.options) == 4


def test_api_generate_questions_teacher(client: TestClient, teacher_headers: dict):
    response = client.post(
        "/api/v1/ai/questions/generate",
        headers=teacher_headers,
        json={
            "subject": "Tiếng Việt",
            "grade": 4,
            "count": 2,
            "use_web_context": True,
            "save_as_draft": True,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["total_generated"] == 2
    assert data["valid_count"] == 2
    assert data["saved_count"] == 2
    assert len(data["questions"]) == 2


def test_api_generate_questions_student_forbidden(client: TestClient, student_headers: dict):
    response = client.post(
        "/api/v1/ai/questions/generate",
        headers=student_headers,
        json={
            "subject": "Toán",
            "grade": 6,
            "count": 2,
        },
    )
    assert response.status_code == 403


def test_clean_math_notation():
    raw_text = r"Tính $A = a \times 4 + b : 2 - c$ với $a = \frac{1}{2}$ và $x \le 5$"
    cleaned = clean_math_notation(raw_text)
    assert "$" not in cleaned
    assert r"\times" not in cleaned
    assert r"\le" not in cleaned
    assert "×" in cleaned
    assert "≤" in cleaned
    assert "1/2" in cleaned

    raw_text_numbers = r"Tính tổng số tiền nhập quạt: 24 \times 400\,000 = 9\,600\,000 (đồng)."
    cleaned_numbers = clean_math_notation(raw_text_numbers)
    assert r"\," not in cleaned_numbers
    assert "400 000" in cleaned_numbers
    assert "9 600 000" in cleaned_numbers


def test_history_geography_fallback_no_duplicate_and_correct_subject(db: Session, teacher_user):
    req = AiQuestionGenerateRequest(
        subject="Lịch sử & Địa lí",
        grade=4,
        count=8,
        difficulty_distribution=DifficultyDistribution(easy=40, medium=40, hard=20),
        use_web_context=True,
        save_as_draft=False,
    )
    # Generate questions (via fallback when GEMINI is mock/offline)
    questions = GeminiQuestionGenerator._fallback_generate_questions(req, "")
    assert len(questions) == 8

    # 1. No duplicates
    texts = [q["question_text"] for q in questions]
    assert len(texts) == len(set(texts)), "Tất cả các câu hỏi phải khác nhau, không được trùng lặp!"

    # 2. No incorrect Vietnamese grammar questions like 'từ ghép' in History & Geography
    for q in questions:
        assert "từ ghép" not in q["question_text"].lower()
        assert "(câu ai #" not in q["question_text"].lower()
        is_valid, errors = BackendQuestionValidator.validate_question(q)
        assert is_valid, f"Validation failed for question: {errors}"
        assert len(q["options"]) == 4
        assert sum(1 for o in q["options"] if o["is_correct"]) == 1


def test_multi_subject_fallback_diversity():
    subjects = ["Toán", "Tiếng Việt", "Khoa học", "Tiếng Anh", "Tin học", "Đạo đức", "Công nghệ"]
    for sub in subjects:
        req = AiQuestionGenerateRequest(
            subject=sub,
            grade=4,
            count=5,
            difficulty_distribution=DifficultyDistribution(easy=40, medium=40, hard=20),
        )
        questions = GeminiQuestionGenerator._fallback_generate_questions(req, "")
        assert len(questions) == 5
        texts = [q["question_text"] for q in questions]
        assert len(texts) == len(set(texts)), f"Môn {sub} có câu hỏi trùng lặp!"
        for q in questions:
            is_valid, errors = BackendQuestionValidator.validate_question(q)
            assert is_valid, f"Môn {sub} có câu hỏi không hợp lệ: {errors}"


def test_geometry_validator_rules():
    # Valid GEOMETRY_SPEC
    valid_spec = {
        "shape": "triangle",
        "vertices": ["A", "B", "C"],
        "dimensions": {"side_a": 3, "side_b": 4, "side_c": 5, "unit": "cm"},
    }
    ok, errs = BackendQuestionValidator.validate_geometry_spec(valid_spec)
    assert ok is True
    assert errs == []

    # Invalid triangle inequality
    bad_triangle = {
        "shape": "triangle",
        "dimensions": {"side_a": 2, "side_b": 3, "side_c": 10, "unit": "cm"},
    }
    ok_bad, errs_bad = BackendQuestionValidator.validate_geometry_spec(bad_triangle)
    assert ok_bad is False
    assert any("bất đẳng thức tam giác" in e for e in errs_bad)

    # Invalid unsupported shape
    ok_shape, errs_shape = BackendQuestionValidator.validate_geometry_spec({"shape": "unknown_poly"})
    assert ok_shape is False
    assert any("chưa được hỗ trợ" in e for e in errs_shape)


def test_geometry_ai_generation_and_exam_flow(
    client: TestClient,
    db: Session,
    teacher_headers: dict,
    student_headers: dict,
):
    # 1. Generate 6 geometry questions with figures via API
    res_gen = client.post(
        "/api/v1/ai/questions/generate",
        headers=teacher_headers,
        json={
            "subject": "Toán",
            "grade": 5,
            "count": 6,
            "question_mode": "GEOMETRY_WITH_FIGURE",
            "geometry_topic": "Hình học tổng hợp",
            "use_web_context": True,
            "save_as_draft": True,
        },
    )
    assert res_gen.status_code == 200
    gen_data = res_gen.json()
    assert gen_data["total_generated"] == 6
    assert gen_data["valid_count"] == 6
    assert gen_data["saved_count"] == 6

    q_ids = []
    for q in gen_data["questions"]:
        assert q["figure_type"] == "GEOMETRY_SPEC"
        assert isinstance(q["figure_data"], dict)
        assert q["figure_data"].get("shape")
        assert q["created_question_id"] is not None
        q_ids.append(q["created_question_id"])

    # 2. Filter questions with has_figure=true
    res_list = client.get(
        "/api/v1/questions/?subject=To%C3%A1n&has_figure=true",
        headers=teacher_headers,
    )
    assert res_list.status_code == 200
    listed_ids = [item["id"] for item in res_list.json()["items"]]
    for qid in q_ids:
        assert qid in listed_ids

    # 3. Approve questions
    res_approve = client.post(
        "/api/v1/questions/batch-status",
        headers=teacher_headers,
        json={"question_ids": q_ids, "status": "APPROVED"},
    )
    assert res_approve.status_code == 200

    # 4. Create & publish geometry exam
    res_exam = client.post(
        "/api/v1/exams/",
        headers=teacher_headers,
        json={
            "title": "Đề kiểm tra Hình học Lớp 5",
            "subject": "Toán",
            "grade": 5,
            "duration_minutes": 30,
            "total_points": 10.0,
            "passing_score": 5.0,
            "shuffle_questions": False,
            "shuffle_options": False,
            "question_ids": q_ids,
        },
    )
    assert res_exam.status_code in (200, 201)
    exam_id = res_exam.json()["id"]

    res_pub = client.post(f"/api/v1/exams/{exam_id}/publish", headers=teacher_headers)
    assert res_pub.status_code == 200

    # 5. Student starts exam -> verify figure_data is delivered & answers remain masked
    res_start = client.post(f"/api/v1/exams/{exam_id}/start", headers=student_headers)
    assert res_start.status_code == 200
    take_data = res_start.json()
    attempt_id = take_data["attempt_id"]
    assert len(take_data["questions"]) == 6
    for sq in take_data["questions"]:
        assert sq["figure_type"] == "GEOMETRY_SPEC"
        assert isinstance(sq["figure_data"], dict)
        assert "explanation" not in sq
        for opt in sq["options"]:
            assert "is_correct" not in opt

    # 6. Submit exam -> verify detailed_answers include figure_data
    res_sub = client.post(f"/api/v1/exams/attempts/{attempt_id}/submit", headers=student_headers)
    assert res_sub.status_code == 200
    sub_data = res_sub.json()
    assert len(sub_data["detailed_answers"]) == 6
    for da in sub_data["detailed_answers"]:
        assert da["figure_type"] == "GEOMETRY_SPEC"
        assert isinstance(da["figure_data"], dict)




