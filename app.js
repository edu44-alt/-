(function (global) {
  const STATUSES = ['할 일', '진행 중', '완료'];
  const AUTH_STORAGE_KEY = 'project-task-auth';
  const SUPABASE_CONFIG = global.SUPABASE_CONFIG || {};
  const SUPABASE_URL = SUPABASE_CONFIG.url || '';
  const SUPABASE_KEY = SUPABASE_CONFIG.key || '';

  function groupTasksByStatus(tasks) { return STATUSES.reduce((groups, status) => { groups[status] = tasks.filter((task) => task.status === status); return groups; }, {}); }
  function getTasksByDate(tasks, date) { return tasks.filter((task) => task.dueDate === date); }
  function authHeaders(key, token) { return { apikey: key, Authorization: `Bearer ${token || key}`, 'Content-Type': 'application/json' }; }
  function parseError(response, fallback) { return response.json().catch(() => ({})).then((body) => { const detail = body.msg || body.message || body.hint || body.details || body.code || ''; throw new Error(`${fallback}${detail ? `: ${detail}` : ''}`); }); }

  class AuthStore {
    constructor(config = SUPABASE_CONFIG) { this.url = config.url || ''; this.key = config.key || ''; this.session = null; }
    setSession(session) { this.session = session || null; if (typeof sessionStorage !== 'undefined') { if (this.session) sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(this.session)); else sessionStorage.removeItem(AUTH_STORAGE_KEY); } return this.session; }
    restore() { if (typeof sessionStorage === 'undefined') return this.session; try { this.session = JSON.parse(sessionStorage.getItem(AUTH_STORAGE_KEY) || 'null'); } catch (error) { this.session = null; } return this.session; }
    isAuthenticated() { return Boolean(this.session?.access_token && this.session?.user?.id); }
    getUser() { return this.session?.user || null; }
    getAccessToken() { return this.session?.access_token || ''; }
    async request(path, options = {}, token = '') { if (!this.url || !this.key) throw new Error('Supabase 공개 설정이 없습니다.'); const response = await fetch(`${this.url}/auth/v1/${path}`, { ...options, headers: { ...authHeaders(this.key, token), ...(options.headers || {}) } }); if (!response.ok) return parseError(response, `인증 요청 실패 (${response.status})`); return response.json(); }
    async signUp(email, password) { const result = await this.request('signup', { method: 'POST', body: JSON.stringify({ email: email.trim(), password }) }); if (result.access_token) this.setSession(result); return result; }
    async signIn(email, password) { const result = await this.request('token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email.trim(), password }) }); this.setSession(result); return result; }
    signOut() { this.setSession(null); }
  }

  function fromSupabaseTask(task) { return { id: task.id, name: task.name, assignee: task.assignee || '', dueDate: task.due_date || '', status: task.status }; }
  function fromSupabaseProject(project) { return { id: project.id, name: project.name, description: project.description || '', createdAt: project.created_at, tasks: (project.tasks || []).map(fromSupabaseTask) }; }
  function toSupabaseProject(userId, project) { return { user_id: userId, name: project.name.trim(), description: (project.description || '').trim() }; }
  function toSupabaseTask(projectId, task) { return { project_id: projectId, name: task.name.trim(), assignee: (task.assignee || '').trim(), due_date: task.dueDate || null, status: task.status }; }

  class SupabaseProjectStore {
    constructor(auth = new AuthStore()) { this.auth = auth; this.projects = []; }
    getProjects() { return this.projects; }
    getProject(id) { return this.projects.find((project) => project.id === id); }
    async request(path, options = {}) { if (!this.auth.isAuthenticated()) throw new Error('로그인이 필요합니다.'); const response = await fetch(`${this.auth.url}/rest/v1/${path}`, { ...options, headers: { ...authHeaders(this.auth.key, this.auth.getAccessToken()), ...(options.headers || {}) } }); if (!response.ok) return parseError(response, `Supabase 요청 실패 (${response.status})`); return response.status === 204 ? null : response.json(); }
    async load() { const rows = await this.request('projects?select=*,tasks(*)&order=created_at.desc'); this.projects = rows.map(fromSupabaseProject); return this.projects; }
    async addProject({ name, description }) { if (!name || !name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.'); const [row] = await this.request('projects', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toSupabaseProject(this.auth.getUser().id, { name, description })) }); const project = fromSupabaseProject(row); this.projects.unshift(project); return project; }
    async updateProject(id, changes) { if (!changes.name || !changes.name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.'); const [row] = await this.request(`projects?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: changes.name.trim(), description: (changes.description || '').trim() }) }); const project = fromSupabaseProject({ ...row, tasks: this.getProject(id)?.tasks || [] }); this.projects = this.projects.map((item) => item.id === id ? project : item); return project; }
    async deleteProject(id) { await this.request(`projects?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); this.projects = this.projects.filter((project) => project.id !== id); }
    async addTask(projectId, data) { if (!data.name || !data.name.trim()) throw new Error('할 일 이름을 입력해 주세요.'); const [row] = await this.request('tasks', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toSupabaseTask(projectId, data)) }); const task = fromSupabaseTask(row); this.getProject(projectId).tasks.push(task); return task; }
    async updateTask(projectId, taskId, changes) { if (!changes.name || !changes.name.trim()) throw new Error('할 일 이름을 입력해 주세요.'); const [row] = await this.request(`tasks?id=eq.${encodeURIComponent(taskId)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toSupabaseTask(projectId, changes)) }); const task = fromSupabaseTask(row); const project = this.getProject(projectId); project.tasks = project.tasks.map((item) => item.id === taskId ? task : item); return task; }
    async deleteTask(projectId, taskId) { await this.request(`tasks?id=eq.${encodeURIComponent(taskId)}`, { method: 'DELETE' }); const project = this.getProject(projectId); project.tasks = project.tasks.filter((task) => task.id !== taskId); }
  }

  function makeId(prefix) { return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
  class ProjectStore {
    constructor(storage) { this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null); this.projects = this.load(); }
    load() { if (!this.storage) return []; try { return JSON.parse(this.storage.getItem('project-task-manager') || '[]'); } catch (error) { return []; } }
    save() { if (this.storage) this.storage.setItem('project-task-manager', JSON.stringify(this.projects)); }
    getProjects() { return this.projects; }
    getProject(id) { return this.projects.find((project) => project.id === id); }
    addProject({ name, description }) { if (!name || !name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.'); const project = { id: makeId('project'), name: name.trim(), description: (description || '').trim(), tasks: [], createdAt: new Date().toISOString() }; this.projects.unshift(project); this.save(); return project; }
    updateProject(id, changes) { const project = this.getProject(id); if (!project) throw new Error('프로젝트를 찾을 수 없습니다.'); if (!changes.name || !changes.name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.'); Object.assign(project, { name: changes.name.trim(), description: (changes.description || '').trim() }); this.save(); return project; }
    deleteProject(id) { this.projects = this.projects.filter((project) => project.id !== id); this.save(); }
    addTask(projectId, data) { const project = this.getProject(projectId); if (!project) throw new Error('프로젝트를 찾을 수 없습니다.'); if (!data.name || !data.name.trim()) throw new Error('할 일 이름을 입력해 주세요.'); const task = { id: makeId('task'), name: data.name.trim(), assignee: (data.assignee || '').trim(), dueDate: data.dueDate || '', status: STATUSES.includes(data.status) ? data.status : '할 일' }; project.tasks.push(task); this.save(); return task; }
    updateTask(projectId, taskId, changes) { const project = this.getProject(projectId); const task = project && project.tasks.find((item) => item.id === taskId); if (!task) throw new Error('할 일을 찾을 수 없습니다.'); if (!changes.name || !changes.name.trim()) throw new Error('할 일 이름을 입력해 주세요.'); Object.assign(task, { name: changes.name.trim(), assignee: (changes.assignee || '').trim(), dueDate: changes.dueDate || '', status: STATUSES.includes(changes.status) ? changes.status : '할 일' }); this.save(); return task; }
    deleteTask(projectId, taskId) { const project = this.getProject(projectId); if (project) project.tasks = project.tasks.filter((task) => task.id !== taskId); this.save(); }
  }

  if (typeof module !== 'undefined') module.exports = { ProjectStore, AuthStore, SupabaseProjectStore, STATUSES, groupTasksByStatus, getTasksByDate, toSupabaseProject, toSupabaseTask };
  global.ProjectStore = ProjectStore; global.AuthStore = AuthStore; global.SupabaseProjectStore = SupabaseProjectStore; global.groupTasksByStatus = groupTasksByStatus; global.getTasksByDate = getTasksByDate;
})(typeof window !== 'undefined' ? window : globalThis);
