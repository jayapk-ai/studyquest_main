// studyquest/static/studyquest/game.js

// Default configuration (same keys)
const defaultConfig = {
  game_title: 'Study Quest',
  welcome_message: 'Learn, Play, Conquer!',
  admin_code: '1234',
  background_color: '#1e1b4b',
  surface_color: '#581c87',
  text_color: '#e9d5ff',
  primary_action_color: '#fbbf24',
  secondary_action_color: '#a855f7'
};

// Use Django config if available
const serverConfig = window.STUDYQUEST_CONFIG || {};
const activeConfig = { ...defaultConfig, ...serverConfig };

// Game state
let allQuestions = [];
let gameQuestions = [];
let currentQuestionIndex = 0;
let score = 0;
let selectedSubject = null;
let questionToDeleteId = null;
let adminAuthenticated = false;
let pendingAdminAction = null;
let parsedBulkData = [];

// ---- Helpers ----
function setConfigUI() {
  document.getElementById('main-title').textContent = activeConfig.game_title;
  document.getElementById('welcome-text').textContent = activeConfig.welcome_message;
  document.getElementById('app').style.backgroundColor = activeConfig.background_color;
}

function apiUrl(path) {
  // same domain
  return path;
}

// ---- API (Django DB) ----
async function fetchQuestions(subject = '') {
  const url = subject ? `${apiUrl('/api/questions/')}?subject=${encodeURIComponent(subject)}` : apiUrl('/api/questions/');
  const res = await fetch(url);
  const data = await res.json();
  if (data.ok) return data.data;
  return [];
}

async function createQuestion(payload) {
  const res = await fetch(apiUrl('/api/questions/'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await res.json();
}

async function deleteQuestion(id, admin_code) {
  const res = await fetch(apiUrl(`/api/questions/${id}/`), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ admin_code }),
  });
  return await res.json();
}

async function verifyAdmin(admin_code) {
  const res = await fetch(apiUrl('/api/admin/verify/'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ admin_code }),
  });
  return await res.json();
}

async function bulkImport(items, admin_code) {
  const res = await fetch(apiUrl('/api/questions/bulk/'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, admin_code }),
  });
  return await res.json();
}

// ---- Initial load ----
async function init() {
  setConfigUI();
  allQuestions = await fetchQuestions();
  updateManageScreen();
  updateSelectionInfo();
}
init();

// ---- Admin code functions ----
function showAdminCodeModal() {
  pendingAdminAction = 'add';
  if (adminAuthenticated) {
    showScreen('add-question-screen');
  } else {
    document.getElementById('admin-code-modal').classList.remove('hidden');
    document.getElementById('admin-code-input').value = '';
    document.getElementById('admin-error').classList.add('hidden');
  }
}

function showAdminCodeModalForManage() {
  pendingAdminAction = 'manage';
  if (adminAuthenticated) {
    showScreen('manage-screen');
  } else {
    document.getElementById('admin-code-modal').classList.remove('hidden');
    document.getElementById('admin-code-input').value = '';
    document.getElementById('admin-error').classList.add('hidden');
  }
}

function closeAdminCodeModal() {
  document.getElementById('admin-code-modal').classList.add('hidden');
  pendingAdminAction = null;
}

async function verifyAdminCode(e) {
  e.preventDefault();

  const enteredCode = document.getElementById('admin-code-input').value;
  const result = await verifyAdmin(enteredCode);

  if (result.ok) {
    adminAuthenticated = true;
    activeConfig.admin_code = enteredCode; // store for delete/import/add
    closeAdminCodeModal();

    if (pendingAdminAction === 'add') {
      showScreen('add-question-screen');
    } else if (pendingAdminAction === 'manage') {
      showScreen('manage-screen');
    }
  } else {
    document.getElementById('admin-error').classList.remove('hidden');
    document.getElementById('admin-code-input').value = '';
  }
}

// ---- Tab switching ----
function switchAddTab(tab) {
  const singleTab = document.getElementById('add-question-form');
  const bulkTab = document.getElementById('bulk-tab');
  const tabSingleBtn = document.getElementById('tab-single');
  const tabBulkBtn = document.getElementById('tab-bulk');

  if (tab === 'single') {
    singleTab.classList.remove('hidden');
    bulkTab.classList.add('hidden');
    tabSingleBtn.classList = 'flex-1 py-2 px-4 bg-amber-400 text-purple-900 font-bold rounded-lg transition-all';
    tabBulkBtn.classList = 'flex-1 py-2 px-4 bg-purple-700 text-white font-bold rounded-lg transition-all hover:bg-purple-600';
  } else {
    singleTab.classList.add('hidden');
    bulkTab.classList.remove('hidden');
    tabSingleBtn.classList = 'flex-1 py-2 px-4 bg-purple-700 text-white font-bold rounded-lg transition-all hover:bg-purple-600';
    tabBulkBtn.classList = 'flex-1 py-2 px-4 bg-amber-400 text-purple-900 font-bold rounded-lg transition-all';
  }
}

// ---- Download template CSV ----
function downloadTemplate() {
  const header = 'Subject,Question,OptionA,OptionB,OptionC,OptionD,CorrectAnswer';
  const example = 'Math,"What is 2 + 2?","3","4","5","6","B"';
  const csv = header + '\n' + example;

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'study-quest-template.csv';
  a.click();
  window.URL.revokeObjectURL(url);
}

// ---- CSV upload ----
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('csv-file');
  if (!input) return;

  input.addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
      try {
        parsedBulkData = parseCSV(event.target.result);

        if (parsedBulkData.length === 0) {
          alert('❌ No valid questions found. Check your CSV format.');
          return;
        }

        const previewContent = document.getElementById('preview-content');
        previewContent.textContent = parsedBulkData.slice(0, 5).map((q, i) =>
          `${i + 1}. ${q.subject} - ${q.question.substring(0, 40)}...`
        ).join('\n');

        document.getElementById('csv-preview').classList.remove('hidden');
        document.getElementById('csv-stats').classList.remove('hidden');
        document.getElementById('stats-count').textContent = parsedBulkData.length;
        document.getElementById('import-btn').disabled = false;
      } catch (error) {
        alert('❌ Error reading CSV: ' + error.message);
      }
    };
    reader.readAsText(file);
  });
});

// ---- CSV parse ----
function parseCSV(text) {
  const lines = text.split('\n').slice(1);
  const questions = [];

  lines.forEach((line, index) => {
    if (!line.trim()) return;

    const parts = parseCSVLine(line);
    if (parts.length !== 7) return;

    const [subject, question, optionA, optionB, optionC, optionD, correctAnswer] = parts.map(p => p.trim());

    if (!['Math', 'Science', 'English'].includes(subject)) return;
    if (!['A', 'B', 'C', 'D'].includes(correctAnswer)) return;
    if (!question || !optionA || !optionB || !optionC || !optionD) return;

    questions.push({
      subject,
      question,
      option_a: optionA,
      option_b: optionB,
      option_c: optionC,
      option_d: optionD,
      correct_answer: correctAnswer
    });
  });

  return questions;
}

function parseCSVLine(line) {
  const parts = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  parts.push(current);
  return parts;
}

// ---- Bulk import ----
async function processBulkImport() {
  if (parsedBulkData.length === 0) return;

  const importBtn = document.getElementById('import-btn');
  const feedbackMsg = document.getElementById('feedback-message');
  const feedback = document.getElementById('import-feedback');

  importBtn.disabled = true;
  importBtn.textContent = 'Importing...';

  const result = await bulkImport(parsedBulkData, activeConfig.admin_code);

  if (!result.ok) {
    feedbackMsg.textContent = '❌ Import failed: ' + (result.error || '');
    feedbackMsg.className = 'font-semibold text-red-400';
  } else {
    feedbackMsg.textContent = `✅ Imported ${result.imported} questions${result.failed > 0 ? ` (${result.failed} failed)` : ''}!`;
    feedbackMsg.className = result.failed > 0 ? 'font-semibold text-orange-400' : 'font-semibold text-green-400';
  }

  feedback.classList.remove('hidden');

  // reload list
  allQuestions = await fetchQuestions();
  updateManageScreen();
  updateSelectionInfo();

  setTimeout(() => {
    document.getElementById('csv-file').value = '';
    document.getElementById('csv-preview').classList.add('hidden');
    document.getElementById('csv-stats').classList.add('hidden');
    feedback.classList.add('hidden');
    importBtn.disabled = false;
    importBtn.textContent = '🚀 Import Questions';
    parsedBulkData = [];
  }, 3000);
}

// ---- Screen navigation ----
function showScreen(screenId) {
  document.querySelectorAll('#app > div').forEach(screen => {
    if (!screen.id.includes('modal')) screen.classList.add('hidden');
  });
  document.getElementById(screenId).classList.remove('hidden');
}

// ---- Subject selection ----
function selectSubject(subject) {
  selectedSubject = subject;
  document.querySelectorAll('.subject-btn').forEach(btn => {
    btn.classList.remove('ring-2', 'ring-amber-400');
  });
  const selectedBtn = document.querySelector(`.subject-btn[data-subject="${subject}"]`);
  selectedBtn.classList.add('ring-2', 'ring-amber-400');
  updateStartButton();
}

function updateStartButton() {
  const startBtn = document.getElementById('start-btn');
  const available = getAvailableQuestions();

  startBtn.disabled = !(selectedSubject && available.length > 0);
  updateSelectionInfo();
}

function getAvailableQuestions() {
  return allQuestions.filter(q => q.subject === selectedSubject);
}

function updateSelectionInfo() {
  const info = document.getElementById('selection-info');
  if (!info) return;

  if (selectedSubject) {
    const available = getAvailableQuestions();
    if (available.length === 0) {
      info.textContent = `No questions available for ${selectedSubject}. Add some first!`;
      info.className = 'text-center text-red-400 text-sm';
    } else {
      info.textContent = `${available.length} questions available`;
      info.className = 'text-center text-green-400 text-sm';
    }
  } else {
    info.textContent = 'Select a subject to start';
    info.className = 'text-center text-purple-300 text-sm';
  }
}

// ---- Start game ----
function startGame() {
  const available = getAvailableQuestions();
  if (available.length === 0) return;

  gameQuestions = [...available].sort(() => Math.random() - 0.5).slice(0, 10);
  currentQuestionIndex = 0;
  score = 0;

  document.getElementById('score-display').textContent = '0';
  document.getElementById('subject-badge').textContent = selectedSubject;

  showScreen('game-screen');
  displayQuestion();
}

function displayQuestion() {
  const question = gameQuestions[currentQuestionIndex];
  const total = gameQuestions.length;

  document.getElementById('question-counter').textContent = `Question ${currentQuestionIndex + 1}/${total}`;
  document.getElementById('progress-fill').style.width = `${((currentQuestionIndex + 1) / total) * 100}%`;
  document.getElementById('question-text').textContent = question.question;

  const optionsContainer = document.getElementById('options-container');
  const options = [
    { letter: 'A', text: question.option_a },
    { letter: 'B', text: question.option_b },
    { letter: 'C', text: question.option_c },
    { letter: 'D', text: question.option_d }
  ];

  optionsContainer.innerHTML = options.map(opt => `
    <button onclick="selectAnswer('${opt.letter}')" class="option-btn py-4 px-6 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white font-semibold text-lg rounded-2xl shadow-lg text-left hover:from-indigo-500 hover:to-indigo-600" data-option="${opt.letter}">
      ${opt.letter}. ${opt.text}
    </button>
  `).join('');

  document.getElementById('feedback-area').classList.add('hidden');
}

function selectAnswer(letter) {
  const question = gameQuestions[currentQuestionIndex];
  const isCorrect = letter === question.correct_answer;
  const buttons = document.querySelectorAll('.option-btn');

  buttons.forEach(btn => btn.disabled = true);

  buttons.forEach(btn => {
    const optionLetter = btn.dataset.option;
    if (optionLetter === question.correct_answer) {
      btn.classList.add('correct-answer');
    } else if (optionLetter === letter && !isCorrect) {
      btn.classList.add('wrong-answer');
    }
  });

  const feedbackArea = document.getElementById('feedback-area');
  const feedbackText = document.getElementById('feedback-text');

  if (isCorrect) {
    score++;
    document.getElementById('score-display').textContent = score;
    feedbackText.textContent = '🎉 Correct! Great job!';
    feedbackText.className = 'text-xl font-bold text-green-400';
  } else {
    feedbackText.textContent = `❌ Oops! The answer was ${question.correct_answer}`;
    feedbackText.className = 'text-xl font-bold text-red-400';
  }

  feedbackArea.classList.remove('hidden');

  if (currentQuestionIndex >= gameQuestions.length - 1) {
    document.getElementById('next-btn').textContent = 'See Results 🏆';
  } else {
    document.getElementById('next-btn').textContent = 'Next Question →';
  }
}

function nextQuestion() {
  currentQuestionIndex++;
  if (currentQuestionIndex >= gameQuestions.length) {
    showResults();
  } else {
    displayQuestion();
  }
}

function showResults() {
  const total = gameQuestions.length;
  const percentage = (score / total) * 100;

  let emoji, message;
  if (percentage === 100) {
    emoji = '🏆';
    message = 'Perfect Score! You\'re a genius!';
  } else if (percentage >= 80) {
    emoji = '🌟';
    message = 'Excellent work! Keep it up!';
  } else if (percentage >= 60) {
    emoji = '👍';
    message = 'Good job! Practice makes perfect!';
  } else if (percentage >= 40) {
    emoji = '💪';
    message = 'Keep trying! You\'ll get better!';
  } else {
    emoji = '📚';
    message = 'Time to study more! You can do it!';
  }

  document.getElementById('result-emoji').textContent = emoji;
  document.getElementById('result-message').textContent = message;
  document.getElementById('final-score').textContent = `${score}/${total}`;

  const stars = Math.ceil((percentage / 100) * 5);
  document.getElementById('stars-display').textContent = '⭐'.repeat(stars) + '☆'.repeat(5 - stars);

  showScreen('results-screen');
}

function exitGame() {
  showScreen('home-screen');
}

// ---- Add question (single) ----
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('add-question-form');
  if (!form) return;

  form.addEventListener('submit', async function (e) {
    e.preventDefault();

    if (allQuestions.length >= 999) {
      document.getElementById('limit-warning').classList.remove('hidden');
      setTimeout(() => document.getElementById('limit-warning').classList.add('hidden'), 3000);
      return;
    }

    const addBtn = document.getElementById('add-btn');
    addBtn.disabled = true;
    addBtn.textContent = 'Adding...';

    const payload = {
      question: document.getElementById('new-question').value,
      option_a: document.getElementById('option-a').value,
      option_b: document.getElementById('option-b').value,
      option_c: document.getElementById('option-c').value,
      option_d: document.getElementById('option-d').value,
      correct_answer: document.getElementById('correct-answer').value,
      subject: document.getElementById('new-subject').value,
      admin_code: activeConfig.admin_code
    };

    const result = await createQuestion(payload);

    if (result.ok) {
      document.getElementById('add-feedback').classList.remove('hidden');
      setTimeout(() => document.getElementById('add-feedback').classList.add('hidden'), 2000);
      form.reset();

      allQuestions = await fetchQuestions();
      updateManageScreen();
      updateSelectionInfo();
    } else {
      alert('❌ ' + (result.error || 'Failed to add'));
    }

    addBtn.disabled = false;
    addBtn.textContent = '✅ Add Question';
  });
});

// ---- Manage screen ----
function applyFilters() {
  updateManageScreen();
}

function updateManageScreen() {
  const filterSubjectEl = document.getElementById('filter-subject');
  const listContainer = document.getElementById('questions-list');
  const countEl = document.getElementById('question-count');
  if (!filterSubjectEl || !listContainer || !countEl) return;

  const filterSubject = filterSubjectEl.value;

  let filtered = [...allQuestions];
  if (filterSubject) filtered = filtered.filter(q => q.subject === filterSubject);

  countEl.textContent = `${filtered.length} questions`;

  if (filtered.length === 0) {
    listContainer.innerHTML = `
      <div class="text-center text-purple-300 py-8">
        <p class="text-4xl mb-2">📝</p>
        <p>No questions found. Add some to get started!</p>
      </div>
    `;
    return;
  }

  const fragment = document.createDocumentFragment();

  filtered.forEach(q => {
    const div = document.createElement('div');
    div.className = 'bg-purple-900/50 backdrop-blur rounded-xl p-4 border border-purple-500/30';
    div.dataset.questionId = q.id;

    const subjectEmoji = q.subject === 'Math' ? '🧮' : q.subject === 'Science' ? '🔬' : '📖';

    div.innerHTML = `
      <div class="flex justify-between items-start gap-3">
        <div class="flex-1 min-w-0">
          <div class="flex gap-2 mb-2 flex-wrap">
            <span class="text-xs bg-purple-700 text-purple-200 px-2 py-1 rounded-full">${subjectEmoji} ${q.subject}</span>
          </div>
          <p class="text-white font-medium truncate">${q.question}</p>
          <p class="text-purple-400 text-sm mt-1">Answer: ${q.correct_answer}</p>
        </div>
        <button onclick="showDeleteModal(${q.id})" class="text-red-400 hover:text-red-300 text-xl p-2 hover:bg-red-500/20 rounded-lg transition-all">🗑️</button>
      </div>
    `;

    fragment.appendChild(div);
  });

  listContainer.innerHTML = '';
  listContainer.appendChild(fragment);
}

// ---- Delete modal ----
function showDeleteModal(id) {
  questionToDeleteId = id;
  document.getElementById('delete-modal').classList.remove('hidden');
}

function closeDeleteModal() {
  document.getElementById('delete-modal').classList.add('hidden');
  questionToDeleteId = null;
}

async function confirmDelete() {
  if (!questionToDeleteId) return;

  const deleteBtn = document.getElementById('confirm-delete-btn');
  deleteBtn.disabled = true;
  deleteBtn.textContent = 'Deleting...';

  const result = await deleteQuestion(questionToDeleteId, activeConfig.admin_code);

  deleteBtn.disabled = false;
  deleteBtn.textContent = 'Delete';
  closeDeleteModal();

  if (result.ok) {
    allQuestions = await fetchQuestions();
    updateManageScreen();
    updateSelectionInfo();
  } else {
    alert('❌ ' + (result.error || 'Delete failed'));
  }
}
