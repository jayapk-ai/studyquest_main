# studyquest/urls.py

from django.urls import path
from . import views

urlpatterns = [
    path("", views.game_page, name="studyquest_game"),

    # API endpoints (DB)
    path("api/questions/", views.api_questions, name="api_questions"),            # GET, POST
    path("api/questions/<int:pk>/", views.api_question_delete, name="api_q_del"), # DELETE
    path("api/admin/verify/", views.api_verify_admin, name="api_verify_admin"),   # POST
    path("api/questions/bulk/", views.api_questions_bulk, name="api_bulk"),       # POST
]
