# studyquest/views.py

import json
from django.conf import settings
from django.http import JsonResponse, HttpResponseNotAllowed
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt
from .models import Question


def game_page(request):
    # Send admin code + config to frontend (same keys as your defaultConfig)
    config = {
        "game_title": "Study Quest",
        "welcome_message": "Learn, Play, Conquer!",
        "admin_code": getattr(settings, "STUDYQUEST_ADMIN_CODE", "1234"),
        "background_color": "#1e1b4b",
        "surface_color": "#581c87",
        "text_color": "#e9d5ff",
        "primary_action_color": "#fbbf24",
        "secondary_action_color": "#a855f7",
    }
    return render(request, "studyquest/game.html", {"config_json": json.dumps(config)})


def _question_to_dict(q: Question):
    return {
        "id": q.id,
        "subject": q.subject,
        "question": q.question,
        "option_a": q.option_a,
        "option_b": q.option_b,
        "option_c": q.option_c,
        "option_d": q.option_d,
        "correct_answer": q.correct_answer,
        "created_at": q.created_at.isoformat(),
    }


@csrf_exempt
def api_questions(request):
    if request.method == "GET":
        subject = request.GET.get("subject", "").strip()
        qs = Question.objects.all().order_by("-id")
        if subject:
            qs = qs.filter(subject=subject)
        return JsonResponse({"ok": True, "data": [_question_to_dict(q) for q in qs]})

    if request.method == "POST":
        try:
            payload = json.loads(request.body.decode("utf-8"))
        except Exception:
            return JsonResponse({"ok": False, "error": "Invalid JSON"}, status=400)

        required = ["subject", "question", "option_a", "option_b", "option_c", "option_d", "correct_answer", "admin_code"]
        for k in required:
            if k not in payload or str(payload[k]).strip() == "":
                return JsonResponse({"ok": False, "error": f"Missing field: {k}"}, status=400)

        if payload["admin_code"] != getattr(settings, "STUDYQUEST_ADMIN_CODE", "1234"):
            return JsonResponse({"ok": False, "error": "Invalid admin code"}, status=403)

        if payload["subject"] not in ["Math", "Science", "English"]:
            return JsonResponse({"ok": False, "error": "Invalid subject"}, status=400)

        if payload["correct_answer"] not in ["A", "B", "C", "D"]:
            return JsonResponse({"ok": False, "error": "Invalid correct answer"}, status=400)

        # Hard cap like your original (999)
        if Question.objects.count() >= 999:
            return JsonResponse({"ok": False, "error": "Maximum 999 questions reached"}, status=400)

        q = Question.objects.create(
            subject=payload["subject"],
            question=payload["question"],
            option_a=payload["option_a"],
            option_b=payload["option_b"],
            option_c=payload["option_c"],
            option_d=payload["option_d"],
            correct_answer=payload["correct_answer"],
        )
        return JsonResponse({"ok": True, "data": _question_to_dict(q)})

    return HttpResponseNotAllowed(["GET", "POST"])


@csrf_exempt
def api_question_delete(request, pk: int):
    if request.method != "DELETE":
        return HttpResponseNotAllowed(["DELETE"])

    try:
        payload = json.loads(request.body.decode("utf-8")) if request.body else {}
    except Exception:
        payload = {}

    admin_code = payload.get("admin_code", "")
    if admin_code != getattr(settings, "STUDYQUEST_ADMIN_CODE", "1234"):
        return JsonResponse({"ok": False, "error": "Invalid admin code"}, status=403)

    try:
        Question.objects.get(pk=pk).delete()
        return JsonResponse({"ok": True})
    except Question.DoesNotExist:
        return JsonResponse({"ok": False, "error": "Not found"}, status=404)


@csrf_exempt
def api_verify_admin(request):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except Exception:
        return JsonResponse({"ok": False, "error": "Invalid JSON"}, status=400)

    code = payload.get("admin_code", "")
    ok = code == getattr(settings, "STUDYQUEST_ADMIN_CODE", "1234")
    return JsonResponse({"ok": ok})


@csrf_exempt
def api_questions_bulk(request):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except Exception:
        return JsonResponse({"ok": False, "error": "Invalid JSON"}, status=400)

    admin_code = payload.get("admin_code", "")
    if admin_code != getattr(settings, "STUDYQUEST_ADMIN_CODE", "1234"):
        return JsonResponse({"ok": False, "error": "Invalid admin code"}, status=403)

    items = payload.get("items", [])
    if not isinstance(items, list) or len(items) == 0:
        return JsonResponse({"ok": False, "error": "No items"}, status=400)

    imported = 0
    failed = 0

    for it in items:
        if Question.objects.count() >= 999:
            failed += (len(items) - imported)
            break
        try:
            subject = it.get("subject", "").strip()
            correct = it.get("correct_answer", "").strip()
            if subject not in ["Math", "Science", "English"]:
                failed += 1
                continue
            if correct not in ["A", "B", "C", "D"]:
                failed += 1
                continue
            fields = ["question", "option_a", "option_b", "option_c", "option_d"]
            if any(not str(it.get(f, "")).strip() for f in fields):
                failed += 1
                continue

            Question.objects.create(
                subject=subject,
                question=it["question"],
                option_a=it["option_a"],
                option_b=it["option_b"],
                option_c=it["option_c"],
                option_d=it["option_d"],
                correct_answer=correct,
            )
            imported += 1
        except Exception:
            failed += 1

    return JsonResponse({"ok": True, "imported": imported, "failed": failed})
