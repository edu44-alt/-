const auth = new AuthStore();
const store = new SupabaseProjectStore(auth);
let selectedProjectId = null;
let editingProjectId = null;
let editingTaskId = null;
let calendarDate = new Date();
let selectedDate = '';
const $ = (selector) => document.querySelector(selector);

function showAuthView() { $('#auth-view').hidden = false; $('#app-shell').hidden = true; }
function showAppView() { $('#auth-view').hidden = true; $('#app-shell').hidden = false; $('#account-email').textContent = auth.getUser()?.email || ''; }
function showAuthError(error) { $('#auth-error').textContent = error.message || '로그인할 수 없습니다.'; }
function authCredentials() { return { email: $('#auth-email').value.trim(), password: $('#auth-password').value }; }

function escapeHtml(value) { return String(value || '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }
function openDialog(id) { $(id).showModal(); }
function closeDialog(id) { const dialog = document.getElementById(id.replace(/^#/, '')); if (dialog?.open) dialog.close(); }
function formatDate(date) { return date ? new Date(`${date}T00:00:00`).toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' }) : '마감일 없음'; }
function dateKey(year, month, day) { return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; }
function renderCalendar(project) { const year = calendarDate.getFullYear(); const month = calendarDate.getMonth(); const firstDay = new Date(year, month, 1).getDay(); const lastDay = new Date(year, month + 1, 0).getDate(); const tasksByDate = project.tasks.reduce((result, task) => { if (task.dueDate) result[task.dueDate] = (result[task.dueDate] || 0) + 1; return result; }, {}); $('#calendar-month').textContent = `${year}년 ${month + 1}월`; const cells = ['일', '월', '화', '수', '목', '금', '토'].map((day) => `<div class="calendar-weekday">${day}</div>`); for (let blank = 0; blank < firstDay; blank += 1) cells.push('<div class="calendar-day blank"></div>'); for (let day = 1; day <= lastDay; day += 1) { const key = dateKey(year, month, day); const count = tasksByDate[key] || 0; cells.push(`<button type="button" class="calendar-day ${selectedDate === key ? 'selected' : ''}" data-calendar-date="${key}"><span>${day}</span>${count ? `<b>${count}</b>` : ''}</button>`); } $('#calendar').innerHTML = cells.join(''); const tasks = selectedDate ? getTasksByDate(project.tasks, selectedDate) : []; $('#selected-date-tasks').innerHTML = selectedDate ? `<strong>${formatDate(selectedDate)} 마감 할 일</strong>${tasks.length ? tasks.map((task) => `<span class="calendar-task">${escapeHtml(task.name)} <small>${escapeHtml(task.assignee || '담당자 미정')}</small></span>`).join('') : '<span class="calendar-no-task">마감 할 일이 없습니다.</span>'}` : '<span class="calendar-hint">날짜를 선택해 주세요.</span>'; }
function render() {
  const projects = store.getProjects();
  if (!selectedProjectId && projects[0]) selectedProjectId = projects[0].id;
  if (selectedProjectId && !store.getProject(selectedProjectId)) selectedProjectId = projects[0]?.id || null;
  $('#project-count').textContent = projects.length;
  $('#project-list').innerHTML = projects.map((project) => `<button class="project-item ${project.id === selectedProjectId ? 'selected' : ''}" data-project-id="${project.id}"><strong>${escapeHtml(project.name)}</strong><span>${project.tasks.length}개의 할 일</span></button>`).join('');
  $('#empty-projects').hidden = projects.length > 0;
  const project = store.getProject(selectedProjectId);
  $('#project-empty-state').hidden = Boolean(project);
  $('#project-detail').hidden = !project;
  if (!project) return;
  $('#detail-name').textContent = project.name;
  $('#detail-description').textContent = project.description || '설명이 없습니다.';
  renderCalendar(project);
  const groups = groupTasksByStatus(project.tasks);
  $('#task-board').innerHTML = Object.entries(groups).map(([status, tasks]) => `<section class="task-column" data-status="${status}"><div class="column-heading"><h4>${status}</h4><span>${tasks.length}</span></div><div class="column-cards">${tasks.map((task) => `<article class="task-item" draggable="true" data-task-id="${task.id}"><div class="task-main"><span class="status status-${task.status === '완료' ? 'done' : task.status === '진행 중' ? 'progress' : 'todo'}">${task.status}</span><h4>${escapeHtml(task.name)}</h4><div class="task-meta"><span>담당자 ${escapeHtml(task.assignee || '미정')}</span><span>마감 ${formatDate(task.dueDate)}</span></div></div><div class="task-actions"><button class="text-button" data-move-task="${task.id}" data-next-status="${status === '할 일' ? '진행 중' : status === '진행 중' ? '완료' : '할 일'}">${status === '완료' ? '되돌리기' : '다음 단계'}</button><button class="text-button" data-edit-task="${task.id}">수정</button><button class="text-button delete-text" data-delete-task="${task.id}">삭제</button></div></article>`).join('')}</div></section>`).join('');
  $('#empty-tasks').hidden = project.tasks.length > 0;
}
async function refresh() {
  try { await store.load(); render(); }
  catch (error) { console.error(error); alert('Supabase에 연결하지 못했습니다. Supabase URL과 공개 키를 확인해 주세요.'); }
}

$('#new-project-button').onclick = () => { editingProjectId = null; $('#project-dialog-title').textContent = '프로젝트 등록'; $('#project-form').reset(); $('#project-error').textContent = ''; openDialog('#project-dialog'); };
$('#project-list').onclick = (event) => { const item = event.target.closest('[data-project-id]'); if (item) { selectedProjectId = item.dataset.projectId; render(); } };
$('#edit-project-button').onclick = () => { const project = store.getProject(selectedProjectId); editingProjectId = project.id; $('#project-dialog-title').textContent = '프로젝트 수정'; $('#project-name').value = project.name; $('#project-description').value = project.description; $('#project-error').textContent = ''; openDialog('#project-dialog'); };
$('#delete-project-button').onclick = async () => { if (confirm('이 프로젝트와 할 일을 모두 삭제할까요?')) { try { await store.deleteProject(selectedProjectId); selectedProjectId = null; render(); } catch (error) { alert(error.message); } } };
$('#project-form').onsubmit = async (event) => { event.preventDefault(); try { const data = { name: $('#project-name').value, description: $('#project-description').value }; if (editingProjectId) await store.updateProject(editingProjectId, data); else selectedProjectId = (await store.addProject(data)).id; closeDialog('project-dialog'); render(); } catch (error) { $('#project-error').textContent = error.message; } };
$('#new-task-button').onclick = () => { editingTaskId = null; $('#task-dialog-title').textContent = '할 일 추가'; $('#task-form').reset(); $('#task-error').textContent = ''; openDialog('#task-dialog'); };
$('#task-board').onclick = async (event) => { const edit = event.target.closest('[data-edit-task]'); const remove = event.target.closest('[data-delete-task]'); const move = event.target.closest('[data-move-task]'); const project = store.getProject(selectedProjectId); if (move) { const task = project.tasks.find((item) => item.id === move.dataset.moveTask); await store.updateTask(project.id, task.id, { ...task, status: move.dataset.nextStatus }); render(); return; } if (edit) { const task = project.tasks.find((item) => item.id === edit.dataset.editTask); editingTaskId = task.id; $('#task-dialog-title').textContent = '할 일 수정'; $('#task-name').value = task.name; $('#task-assignee').value = task.assignee; $('#task-due-date').value = task.dueDate; $('#task-status').value = task.status; $('#task-error').textContent = ''; openDialog('#task-dialog'); } if (remove && confirm('이 할 일을 삭제할까요?')) { await store.deleteTask(project.id, remove.dataset.deleteTask); render(); } };
$('#task-board').addEventListener('dragstart', (event) => { const card = event.target.closest('[data-task-id]'); if (card) event.dataTransfer.setData('text/plain', card.dataset.taskId); });
$('#task-board').addEventListener('dragover', (event) => { if (event.target.closest('[data-status]')) event.preventDefault(); });
$('#task-board').addEventListener('drop', async (event) => { const column = event.target.closest('[data-status]'); if (!column) return; event.preventDefault(); const taskId = event.dataTransfer.getData('text/plain'); const project = store.getProject(selectedProjectId); const task = project.tasks.find((item) => item.id === taskId); if (task && task.status !== column.dataset.status) { await store.updateTask(project.id, task.id, { ...task, status: column.dataset.status }); render(); } });
$('#task-form').onsubmit = async (event) => { event.preventDefault(); try { const data = { name: $('#task-name').value, assignee: $('#task-assignee').value, dueDate: $('#task-due-date').value, status: $('#task-status').value }; if (editingTaskId) await store.updateTask(selectedProjectId, editingTaskId, data); else await store.addTask(selectedProjectId, data); closeDialog('task-dialog'); render(); } catch (error) { $('#task-error').textContent = error.message; } };
$('#previous-month').onclick = () => { calendarDate.setMonth(calendarDate.getMonth() - 1); render(); }; $('#next-month').onclick = () => { calendarDate.setMonth(calendarDate.getMonth() + 1); render(); }; $('#calendar').onclick = (event) => { const day = event.target.closest('[data-calendar-date]'); if (day) { selectedDate = day.dataset.calendarDate; render(); } };
document.querySelectorAll('[data-close]').forEach((button) => { button.onclick = () => closeDialog(button.dataset.close); });

$('#auth-form').onsubmit = async (event) => {
  event.preventDefault();
  $('#auth-error').textContent = '';
  try { const { email, password } = authCredentials(); const result = await auth.signIn(email, password); showAppView(); $('#auth-hint').textContent = ''; await refresh(); return result; }
  catch (error) { showAuthError(error); }
};

$('#signup-button').onclick = async () => {
  $('#auth-error').textContent = '';
  try {
    const { email, password } = authCredentials();
    const result = await auth.signUp(email, password);
    if (auth.isAuthenticated()) { showAppView(); await refresh(); }
    else $('#auth-hint').textContent = result.user ? '가입 완료! 이메일을 확인한 뒤 로그인해 주세요.' : '가입 안내를 확인해 주세요.';
  } catch (error) { showAuthError(error); }
};

$('#logout-button').onclick = () => { auth.signOut(); selectedProjectId = null; $('#auth-form').reset(); $('#auth-hint').textContent = '처음이면 회원가입을 눌러 주세요.'; showAuthView(); };

async function initialize() {
  auth.restore();
  if (!auth.isAuthenticated()) { showAuthView(); return; }
  showAppView();
  await refresh();
}

initialize();
