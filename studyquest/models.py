# studyquest/models.py

from django.db import models

class Question(models.Model):
    SUBJECT_CHOICES = [
        ("Math", "Math"),
        ("Science", "Science"),
        ("English", "English"),
    ]

    subject = models.CharField(max_length=20, choices=SUBJECT_CHOICES)
    question = models.TextField()

    option_a = models.CharField(max_length=255)
    option_b = models.CharField(max_length=255)
    option_c = models.CharField(max_length=255)
    option_d = models.CharField(max_length=255)

    correct_answer = models.CharField(
        max_length=1,
        choices=[("A", "A"), ("B", "B"), ("C", "C"), ("D", "D")]
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.subject}: {self.question[:50]}"
