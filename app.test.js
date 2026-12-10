const test = require('node:test');
const assert = require('node:assert/strict');
const { ProjectStore, AuthStore, groupTasksByStatus, getTasksByDate, toSupabaseProject, toSupabaseTask } = require('./app.js');

test('로그인 세션에서 현재 사용자와 인증 상태를 확인한다', () => {
  const auth = new AuthStore({ url: 'https://example.supabase.co', key: 'publishable-key' });
  auth.setSession({ access_token: 'access-token', user: { id: 'user-1', email: 'hello@example.com' } });

  assert.equal(auth.isAuthenticated(), true);
  assert.equal(auth.getUser().id, 'user-1');
  assert.equal(auth.getAccessToken(), 'access-token');
});

test('프로젝트 저장 데이터에 로그인한 사용자 ID를 포함한다', () => {
  assert.deepEqual(toSupabaseProject('user-1', { name: '웹앱', description: '설명' }), {
    user_id: 'user-1', name: '웹앱', description: '설명'
  });
});

test('프로젝트를 등록하고 목록에서 조회한다', () => {
  const store = new ProjectStore();
  const project = store.addProject({ name: '웹앱 만들기', description: '간단한 관리 앱' });

  assert.equal(store.getProjects().length, 1);
  assert.equal(project.name, '웹앱 만들기');
  assert.deepEqual(project.tasks, []);
});

test('프로젝트 이름이 없으면 등록하지 않는다', () => {
  const store = new ProjectStore();
  assert.throws(() => store.addProject({ name: '  ', description: '' }), /프로젝트 이름/);
});

test('프로젝트를 수정하고 삭제한다', () => {
  const store = new ProjectStore();
  const project = store.addProject({ name: '초안', description: '' });

  store.updateProject(project.id, { name: '완성본', description: '설명 변경' });
  assert.equal(store.getProject(project.id).name, '완성본');
  assert.equal(store.getProject(project.id).description, '설명 변경');

  store.deleteProject(project.id);
  assert.equal(store.getProjects().length, 0);
});

test('프로젝트에 할 일을 등록하고 수정한다', () => {
  const store = new ProjectStore();
  const project = store.addProject({ name: '웹앱', description: '' });
  const task = store.addTask(project.id, {
    name: '화면 만들기',
    assignee: '민수',
    dueDate: '2026-12-20',
    status: '진행 중'
  });

  assert.equal(store.getProject(project.id).tasks[0].name, '화면 만들기');
  store.updateTask(project.id, task.id, { name: '화면 완성', status: '완료' });
  assert.equal(store.getProject(project.id).tasks[0].name, '화면 완성');
  assert.equal(store.getProject(project.id).tasks[0].status, '완료');
});

test('할 일 이름이 없으면 등록하지 않는다', () => {
  const store = new ProjectStore();
  const project = store.addProject({ name: '웹앱', description: '' });
  assert.throws(() => store.addTask(project.id, { name: '', assignee: '', dueDate: '', status: '할 일' }), /할 일 이름/);
});

test('할 일을 진행 상태별 세 칸으로 분류한다', () => {
  const grouped = groupTasksByStatus([
    { id: '1', name: 'A', status: '할 일' },
    { id: '2', name: 'B', status: '진행 중' },
    { id: '3', name: 'C', status: '완료' }
  ]);

  assert.deepEqual(Object.keys(grouped), ['할 일', '진행 중', '완료']);
  assert.equal(grouped['진행 중'][0].name, 'B');
});

test('특정 날짜의 마감 할 일만 찾는다', () => {
  const tasks = [
    { id: '1', name: '오늘 할 일', dueDate: '2026-12-10' },
    { id: '2', name: '내일 할 일', dueDate: '2026-12-11' },
    { id: '3', name: '마감일 없음', dueDate: '' }
  ];

  assert.deepEqual(getTasksByDate(tasks, '2026-12-10').map((task) => task.name), ['오늘 할 일']);
});

test('할 일을 Supabase 열 이름으로 변환한다', () => {
  assert.deepEqual(toSupabaseTask('project-1', {
    name: '화면 만들기', assignee: '민수', dueDate: '2026-12-20', status: '진행 중'
  }), {
    project_id: 'project-1', name: '화면 만들기', assignee: '민수', due_date: '2026-12-20', status: '진행 중'
  });
});
