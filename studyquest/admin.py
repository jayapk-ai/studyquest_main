# studyquest/admin.py

from django.contrib import admin
from .models import Question

@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ("id", "subject", "correct_answer", "created_at")
    search_fields = ("question",)
    list_filter = ("subject",)
