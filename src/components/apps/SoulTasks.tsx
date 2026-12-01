import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  CheckSquare,
  Search,
  Calendar,
  Flag,
  X,
  ListChecks,
  LayoutGrid,
  List,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

interface TaskItem {
  id: string;
  project: string;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  due_date: string;
  checklist: ChecklistItem[];
}

const COLUMNS: Array<{ id: TaskItem['status']; label: string; dot: string }> = [
  { id: 'todo', label: 'To Do', dot: 'bg-slate-400' },
  { id: 'in_progress', label: 'In Progress', dot: 'bg-[#0078D4]' },
  { id: 'review', label: 'In Review', dot: 'bg-amber-500' },
  { id: 'done', label: 'Completed', dot: 'bg-[#008272]' },
];

const PRIORITY_STYLE: Record<TaskItem['priority'], string> = {
  low: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  medium: 'bg-blue-50 text-[#0078D4] dark:bg-blue-950/50 dark:text-blue-300',
  high: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  urgent: 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300',
};

export function SoulTasks() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const [projectFilter, setProjectFilter] = useState('all');
  const [smartFilter, setSmartFilter] = useState<'all' | 'high' | 'today' | 'done'>('all');
  const [search, setSearch] = useState('');

  const [title, setTitle] = useState('');
  const [project, setProject] = useState('Platform Launch');
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');
  const [dueDate, setDueDate] = useState('');

  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [newSubtask, setNewSubtask] = useState('');

  const loadTasks = async () => {
    const res = await apiFetch<{ tasks: TaskItem[] }>('/api/tasks');
    setTasks(res.tasks);
    if (activeTask) {
      const updated = res.tasks.find((t) => t.id === activeTask.id);
      if (updated) setActiveTask(updated);
    }
  };

  useEffect(() => {
    loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await apiFetch('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ title, project, priority, due_date: dueDate }),
    });
    setTitle('');
    loadTasks();
  };

  const handleUpdateTask = async (id: string, patch: Partial<TaskItem>) => {
    const res = await apiFetch<{ task: TaskItem }>(`/api/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    setTasks((prev) => prev.map((t) => (t.id === id ? res.task : t)));
    if (activeTask?.id === id) setActiveTask(res.task);
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/tasks/${id}`, { method: 'DELETE' });
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (activeTask?.id === id) setActiveTask(null);
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask || !newSubtask.trim()) return;
    const nextChecklist = [
      ...(activeTask.checklist || []),
      { id: crypto.randomUUID(), text: newSubtask.trim(), done: false },
    ];
    setNewSubtask('');
    await handleUpdateTask(activeTask.id, { checklist: nextChecklist });
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const projects = Array.from(new Set(tasks.map((t) => t.project)));

  const visible = tasks.filter((t) => {
    if (projectFilter !== 'all' && t.project !== projectFilter) return false;
    if (smartFilter === 'high' && t.priority !== 'high' && t.priority !== 'urgent') return false;
    if (smartFilter === 'today' && t.due_date !== todayIso) return false;
    if (smartFilter === 'done' && t.status !== 'done') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return t.title.toLowerCase().includes(q) || t.project.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q);
    }
    return true;
  });

  const stats = {
    total: tasks.length,
    inProgress: tasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length,
    urgent: tasks.filter((t) => (t.priority === 'high' || t.priority === 'urgent') && t.status !== 'done').length,
    done: tasks.filter((t) => t.status === 'done').length,
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      {/* Planner Command Bar */}
      <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="pl-8 pr-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
            />
          </div>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            aria-label="Filter by project"
            className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1017]"
          >
            <option value="all">All Plans ({tasks.length})</option>
            {projects.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0D1017] p-0.5 rounded-md border border-slate-200 dark:border-slate-800">
            {([
              ['all', 'All'],
              ['high', 'Priority'],
              ['today', 'Due Today'],
              ['done', 'Completed'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSmartFilter(id)}
                className={`px-2.5 py-1 rounded text-xs whitespace-nowrap shrink-0 ${
                  smartFilter === id
                    ? 'bg-white dark:bg-[#1E2430] font-semibold text-[#008272] dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="hidden xl:flex items-center gap-3 text-slate-500 tabular-nums">
            <span>Active: <strong className="text-slate-800 dark:text-slate-200">{stats.inProgress}</strong></span>
            <span>High/Urgent: <strong className="text-amber-600">{stats.urgent}</strong></span>
            <span>Done: <strong className="text-[#008272]">{stats.done}/{stats.total}</strong></span>
          </div>
          <div className="flex p-0.5 rounded-md bg-slate-100 dark:bg-[#0D1017] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setView('kanban')}
              className={`px-2.5 py-1 rounded flex items-center gap-1 whitespace-nowrap shrink-0 ${
                view === 'kanban' ? 'bg-white dark:bg-[#1E2430] font-semibold text-[#008272] dark:text-teal-300' : ''
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              className={`px-2.5 py-1 rounded flex items-center gap-1 whitespace-nowrap shrink-0 ${
                view === 'list' ? 'bg-white dark:bg-[#1E2430] font-semibold text-[#008272] dark:text-teal-300' : ''
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>
        </div>
      </div>

      {/* Quick Add Task Strip */}
      <form
        onSubmit={handleCreate}
        className="mx-6 mt-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-wrap items-center gap-2 text-xs shadow-2xs"
      >
        <input
          type="text"
          required
          placeholder="Add a task to your plan..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="flex-1 min-w-[200px] px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
        />
        <input
          type="text"
          placeholder="Plan / Bucket"
          value={project}
          onChange={(e) => setProject(e.target.value)}
          className="w-36 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
        />
        <select
          aria-label="New task priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}
          className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>
        <input
          type="date"
          aria-label="New task due date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
        />
        <button
          type="button"
          onClick={() => setDueDate(new Date().toISOString().slice(0, 10))}
          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#008272] text-[11px] whitespace-nowrap"
        >
          Today
        </button>
        <button
          type="button"
          onClick={() => {
            const d = new Date();
            d.setDate(d.getDate() + 1);
            setDueDate(d.toISOString().slice(0, 10));
          }}
          className="px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:border-[#008272] text-[11px] whitespace-nowrap"
        >
          Tomorrow
        </button>
        <button
          type="submit"
          className="px-3.5 py-1.5 rounded-md bg-[#008272] hover:bg-[#00695C] text-white font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Add Task
        </button>
      </form>

      {/* Board Progress Analytics Strip */}
      <div className="mx-6 mt-3 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-1 min-w-[200px]">
          <span className="font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">Plan Progress</span>
          <div className="flex-1 max-w-xs h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-[#008272] rounded-full transition-all"
              style={{ width: `${stats.total ? Math.round((stats.done / stats.total) * 100) : 0}%` }}
            />
          </div>
          <span className="font-mono text-[11px] font-semibold text-[#008272] tabular-nums">
            {stats.total ? Math.round((stats.done / stats.total) * 100) : 0}%
          </span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-500 tabular-nums">
          <span>Active: <strong className="text-slate-800 dark:text-slate-200">{stats.inProgress}</strong></span>
          <span>High/Urgent: <strong className="text-amber-600">{stats.urgent}</strong></span>
          <span>Completed: <strong className="text-[#008272]">{stats.done}/{stats.total}</strong></span>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-6 overflow-y-auto">
        {view === 'kanban' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 h-full">
            {COLUMNS.map((col) => {
              const colTasks = visible.filter((t) => t.status === col.id);
              return (
                <div
                  key={col.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${col.dot}`} />
                      {col.label}
                    </span>
                    <span className="text-slate-400 tabular-nums">{colTasks.length}</span>
                  </div>
                  <div className="space-y-2.5 flex-1">
                    {colTasks.map((t) => {
                      const doneSubs = (t.checklist || []).filter((c) => c.done).length;
                      const totalSubs = (t.checklist || []).length;
                      const isOverdue = Boolean(t.due_date && t.due_date < todayIso && t.status !== 'done');
                      return (
                        <div
                          key={t.id}
                          className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1017] hover:border-[#008272]/50 transition space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveTask(t)}
                              className="text-xs font-semibold text-left hover:text-[#008272] dark:hover:text-teal-300 flex-1"
                            >
                              {t.title}
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${t.title}`}
                              onClick={() => handleDelete(t.id)}
                              className="text-slate-400 hover:text-red-500 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className={`px-1.5 py-0.5 rounded font-medium capitalize ${PRIORITY_STYLE[t.priority]}`}>
                              {t.priority}
                            </span>
                            <span className="text-slate-500">{t.project}</span>
                            {t.due_date && (
                              <span className={`flex items-center gap-1 tabular-nums ${isOverdue ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
                                <Calendar className="w-3 h-3" /> {t.due_date}
                              </span>
                            )}
                            {totalSubs > 0 && (
                              <span className="flex items-center gap-1 text-slate-500 tabular-nums">
                                <ListChecks className="w-3 h-3" /> {doneSubs}/{totalSubs}
                              </span>
                            )}
                          </div>

                          <select
                            aria-label={`Status for ${t.title}`}
                            value={t.status}
                            onChange={(e) => handleUpdateTask(t.id, { status: e.target.value as TaskItem['status'] })}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] text-[11px]"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.id} value={c.id}>{c.label}</option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                    {colTasks.length === 0 && (
                      <div className="text-[11px] text-slate-400 text-center py-6">No tasks</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((t) => (
              <div key={t.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label={`Toggle complete ${t.title}`}
                    onClick={() => handleUpdateTask(t.id, { status: t.status === 'done' ? 'todo' : 'done' })}
                    className={t.status === 'done' ? 'text-[#008272]' : 'text-slate-400 hover:text-[#008272]'}
                  >
                    <CheckSquare className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveTask(t)}
                      className={`font-semibold text-left hover:underline ${t.status === 'done' ? 'line-through text-slate-400' : ''}`}
                    >
                      {t.title}
                    </button>
                    <div className="text-slate-500 flex items-center gap-2 mt-0.5">
                      <span>{t.project}</span>
                      <span className={`px-1.5 py-0.5 rounded capitalize ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>
                      {t.due_date && <span className="tabular-nums">Due {t.due_date}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Status for ${t.title}`}
                    value={t.status}
                    onChange={(e) => handleUpdateTask(t.id, { status: e.target.value as TaskItem['status'] })}
                    className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  >
                    {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                  <button type="button" aria-label={`Delete ${t.title}`} onClick={() => handleDelete(t.id)} className="text-slate-400 hover:text-red-500">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Task Detail Modal */}
      {activeTask && (
        <div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#008272] dark:text-teal-300">
                <Flag className="w-4 h-4" /> Task Details
              </div>
              <button type="button" aria-label="Close task details" onClick={() => setActiveTask(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block font-medium text-slate-500 mb-1">Task Title</label>
                <input
                  type="text"
                  value={activeTask.title}
                  onChange={(e) => setActiveTask({ ...activeTask, title: e.target.value })}
                  onBlur={() => handleUpdateTask(activeTask.id, { title: activeTask.title })}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-500 mb-1">Status</label>
                  <select
                    value={activeTask.status}
                    onChange={(e) => handleUpdateTask(activeTask.id, { status: e.target.value as TaskItem['status'] })}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  >
                    {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-500 mb-1">Priority</label>
                  <select
                    value={activeTask.priority}
                    onChange={(e) => handleUpdateTask(activeTask.id, { priority: e.target.value as TaskItem['priority'] })}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-500 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={activeTask.due_date || ''}
                    onChange={(e) => handleUpdateTask(activeTask.id, { due_date: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-500 mb-1">Notes / Description</label>
                <textarea
                  rows={3}
                  value={activeTask.description || ''}
                  onChange={(e) => setActiveTask({ ...activeTask, description: e.target.value })}
                  onBlur={() => handleUpdateTask(activeTask.id, { description: activeTask.description })}
                  placeholder="Add execution notes, links, or acceptance criteria..."
                  className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-[#008272]" /> Subtasks Checklist
                </div>
                <div className="space-y-1.5">
                  {(activeTask.checklist || []).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#0D1017]">
                      <label className="flex items-center gap-2 cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={(e) => {
                            const next = activeTask.checklist.map((c) =>
                              c.id === item.id ? { ...c, done: e.target.checked } : c
                            );
                            handleUpdateTask(activeTask.id, { checklist: next });
                          }}
                        />
                        <span className={item.done ? 'line-through text-slate-400' : ''}>{item.text}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const next = activeTask.checklist.filter((c) => c.id !== item.id);
                          handleUpdateTask(activeTask.id, { checklist: next });
                        }}
                        className="text-slate-400 hover:text-red-500"
                        aria-label={`Remove subtask ${item.text}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddSubtask} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    placeholder="Add a subtask..."
                    className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                  />
                  <button type="submit" className="px-3 py-1.5 rounded bg-[#008272] text-white font-medium">
                    Add
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
