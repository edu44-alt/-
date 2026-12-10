(function (global) {
  const STATUSES = ['할 일', '진행 중', '완료'];
  function groupTasksByStatus(tasks) {
    return STATUSES.reduce((groups, status) => {
      groups[status] = tasks.filter((task) => task.status === status);
      return groups;
    }, {});
  }
  function getTasksByDate(tasks, date) {
    return tasks.filter((task) => task.dueDate === date);
  }
  const SUPABASE_CONFIG = global.SUPABASE_CONFIG || {};
  const SUPABASE_URL = SUPABASE_CONFIG.url || '';
  const SUPABASE_KEY = SUPABASE_CONFIG.key || '';
  const SUPABASE_HEADERS = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' };
  function fromSupabaseTask(task) { return { id: task.id, name: task.name, assignee: task.assignee || '', dueDate: task.due_date || '', status: task.status }; }
  function fromSupabaseProject(project) { return { id: project.id, name: project.name, description: project.description || '', createdAt: project.created_at, tasks: (project.tasks || []).map(fromSupabaseTask) }; }
  function toSupabaseTask(projectId, task) { return { project_id: projectId, name: task.name.trim(), assignee: (task.assignee || '').trim(), due_date: task.dueDate || null, status: task.status }; }

  class SupabaseProjectStore {
    constructor() { this.projects = []; }
    getProjects() { return this.projects; }
    getProject(id) { return this.projects.find((project) => project.id === id); }
    async request(path, options = {}) { if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('supabase-config.js 설정이 없습니다.'); const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...options, headers: { ...SUPABASE_HEADERS, ...(options.headers || {}) } }); if (!response.ok) { let detail = ''; try { const body = await response.json(); detail = body.message || body.hint || body.details || body.code || ''; } catch (error) {} throw new Error(`Supabase 요청 실패 (${response.status})${detail ? `: ${detail}` : ''}`); } return response.status === 204 ? null : response.json(); }
    async load() { const rows = await this.request('projects?select=*,tasks(*)&order=created_at.desc'); this.projects = rows.map(fromSupabaseProject); return this.projects; }
    async addProject({ name, description }) { if (!name || !name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.'); const [row] = await this.request('projects', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: name.trim(), description: (description || '').trim() }) }); const project = fromSupabaseProject(row); this.projects.unshift(project); return project; }
    async updateProject(id, changes) { if (!changes.name || !changes.name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.'); const [row] = await this.request(`projects?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name: changes.name.trim(), description: (changes.description || '').trim() }) }); const project = fromSupabaseProject({ ...row, tasks: this.getProject(id)?.tasks || [] }); this.projects = this.projects.map((item) => item.id === id ? project : item); return project; }
    async deleteProject(id) { await this.request(`projects?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); this.projects = this.projects.filter((project) => project.id !== id); }
    async addTask(projectId, data) { if (!data.name || !data.name.trim()) throw new Error('할 일 이름을 입력해 주세요.'); const [row] = await this.request('tasks', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toSupabaseTask(projectId, data)) }); const task = fromSupabaseTask(row); this.getProject(projectId).tasks.push(task); return task; }
    async updateTask(projectId, taskId, changes) { if (!changes.name || !changes.name.trim()) throw new Error('할 일 이름을 입력해 주세요.'); const [row] = await this.request(`tasks?id=eq.${encodeURIComponent(taskId)}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(toSupabaseTask(projectId, changes)) }); const task = fromSupabaseTask(row); const project = this.getProject(projectId); project.tasks = project.tasks.map((item) => item.id === taskId ? task : item); return task; }
    async deleteTask(projectId, taskId) { await this.request(`tasks?id=eq.${encodeURIComponent(taskId)}`, { method: 'DELETE' }); const project = this.getProject(projectId); project.tasks = project.tasks.filter((task) => task.id !== taskId); }
  }

  function makeId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  class ProjectStore {
    constructor(storage) {
      this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      this.projects = this.load();
    }

    load() {
      if (!this.storage) return [];
      try {
        return JSON.parse(this.storage.getItem('project-task-manager') || '[]');
      } catch (error) {
        return [];
      }
    }

    save() {
      if (this.storage) this.storage.setItem('project-task-manager', JSON.stringify(this.projects));
    }

    getProjects() { return this.projects; }
    getProject(id) { return this.projects.find((project) => project.id === id); }

    addProject({ name, description }) {
      if (!name || !name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.');
      const project = { id: makeId('project'), name: name.trim(), description: (description || '').trim(), tasks: [], createdAt: new Date().toISOString() };
      this.projects.unshift(project);
      this.save();
      return project;
    }

    updateProject(id, changes) {
      const project = this.getProject(id);
      if (!project) throw new Error('프로젝트를 찾을 수 없습니다.');
      if (!changes.name || !changes.name.trim()) throw new Error('프로젝트 이름을 입력해 주세요.');
      Object.assign(project, { name: changes.name.trim(), description: (changes.description || '').trim() });
      this.save();
      return project;
    }

    deleteProject(id) {
      this.projects = this.projects.filter((project) => project.id !== id);
      this.save();
    }

    addTask(projectId, data) {
      const project = this.getProject(projectId);
      if (!project) throw new Error('프로젝트를 찾을 수 없습니다.');
      if (!data.name || !data.name.trim()) throw new Error('할 일 이름을 입력해 주세요.');
      const task = { id: makeId('task'), name: data.name.trim(), assignee: (data.assignee || '').trim(), dueDate: data.dueDate || '', status: STATUSES.includes(data.status) ? data.status : '할 일' };
      project.tasks.push(task);
      this.save();
      return task;
    }

    updateTask(projectId, taskId, changes) {
      const project = this.getProject(projectId);
      const task = project && project.tasks.find((item) => item.id === taskId);
      if (!task) throw new Error('할 일을 찾을 수 없습니다.');
      if (!changes.name || !changes.name.trim()) throw new Error('할 일 이름을 입력해 주세요.');
      Object.assign(task, { name: changes.name.trim(), assignee: (changes.assignee || '').trim(), dueDate: changes.dueDate || '', status: STATUSES.includes(changes.status) ? changes.status : '할 일' });
      this.save();
      return task;
    }

    deleteTask(projectId, taskId) {
      const project = this.getProject(projectId);
      if (project) project.tasks = project.tasks.filter((task) => task.id !== taskId);
      this.save();
    }
  }

  if (typeof module !== 'undefined') module.exports = { ProjectStore, SupabaseProjectStore, STATUSES, groupTasksByStatus, getTasksByDate, toSupabaseTask };
  global.ProjectStore = ProjectStore;
  global.SupabaseProjectStore = SupabaseProjectStore;
  global.groupTasksByStatus = groupTasksByStatus;
  global.getTasksByDate = getTasksByDate;
})(typeof window !== 'undefined' ? window : globalThis);
