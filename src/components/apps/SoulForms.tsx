import React, { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  ExternalLink,
  Download,
  BarChart2,
  ClipboardList,
  ArrowUp,
  ArrowDown,
  Copy,
  Eye,
  Code2,
  Files,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';

export interface FormQuestion {
  id: string;
  label: string;
  type: 'short_text' | 'long_text' | 'choice' | 'checkboxes' | 'dropdown' | 'rating' | 'date';
  required: boolean;
  options?: string[];
}

interface SoulForm {
  id: string;
  slug: string;
  title: string;
  description: string;
  theme_color?: string;
  max_responses?: number;
  questions: FormQuestion[];
  published: boolean;
  responses: Array<{ id: string; answers: Record<string, unknown>; submitted_at: string }>;
}

const QUESTION_TYPES_WITH_OPTIONS = new Set(['choice', 'checkboxes', 'dropdown']);

export function SoulForms() {
  const [forms, setForms] = useState<SoulForm[]>([]);
  const [activeId, setActiveId] = useState('');
  const [tab, setTab] = useState<'builder' | 'preview' | 'responses'>('builder');
  const [copiedSlug, setCopiedSlug] = useState('');
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, string | string[]>>({});
  const [previewStatus, setPreviewStatus] = useState('');
  const [showEmbedModal, setShowEmbedModal] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);

  const loadForms = async () => {
    const res = await apiFetch<{ forms: SoulForm[] }>('/api/forms');
    setForms(res.forms);
    if (!activeId && res.forms[0]) setActiveId(res.forms[0].id);
  };

  useEffect(() => {
    loadForms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeForm = forms.find((f) => f.id === activeId);
  const accent = activeForm?.theme_color || '#03787C';

  const FORM_TEMPLATES: Record<string, { title: string; description: string; questions: FormQuestion[] }> = {
    feedback: {
      title: 'Customer Feedback Survey',
      description: 'Share your feedback with our team.',
      questions: [
        { id: 'q1', label: 'Your Name', type: 'short_text', required: true },
        { id: 'q2', label: 'Overall Satisfaction', type: 'choice', required: true, options: ['Excellent', 'Good', 'Needs Improvement'] },
        { id: 'q3', label: 'Features Used', type: 'checkboxes', required: false, options: ['Writer', 'Sheets', 'Slides', 'Drive'] },
        { id: 'q4', label: 'Product Quality (1-5)', type: 'rating', required: false },
      ],
    },
    rsvp: {
      title: 'Team Event RSVP',
      description: 'Confirm your attendance and session preferences.',
      questions: [
        { id: 'q1', label: 'Full Name', type: 'short_text', required: true },
        { id: 'q2', label: 'Attendance Mode', type: 'dropdown', required: true, options: ['In Person', 'Virtual', 'Unable to Attend'] },
        { id: 'q3', label: 'Preferred Date', type: 'date', required: false },
      ],
    },
    bug: {
      title: 'Issue & Bug Report',
      description: 'Log reproduction steps and severity for engineering triage.',
      questions: [
        { id: 'q1', label: 'Issue Summary', type: 'short_text', required: true },
        { id: 'q2', label: 'Severity Level', type: 'choice', required: true, options: ['Critical', 'High', 'Medium', 'Low'] },
        { id: 'q3', label: 'Steps to Reproduce', type: 'long_text', required: true },
      ],
    },
  };

  const handleCreate = async (tplKey: keyof typeof FORM_TEMPLATES = 'feedback') => {
    const tpl = FORM_TEMPLATES[tplKey] || FORM_TEMPLATES.feedback;
    const res = await apiFetch<{ form: SoulForm }>('/api/forms', {
      method: 'POST',
      body: JSON.stringify(tpl),
    });
    setForms((prev) => [res.form, ...prev]);
    setActiveId(res.form.id);
  };

  const handleDuplicateForm = async () => {
    if (!activeForm) return;
    const res = await apiFetch<{ form: SoulForm }>(`/api/forms/${activeForm.id}/duplicate`, {
      method: 'POST',
    });
    setForms((prev) => [res.form, ...prev]);
    setActiveId(res.form.id);
  };

  const updateForm = async (patch: Partial<SoulForm>) => {
    if (!activeForm) return;
    setForms((prev) => prev.map((f) => (f.id === activeForm.id ? { ...f, ...patch } : f)));
    await apiFetch(`/api/forms/${activeForm.id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    if (!activeForm) return;
    const target = idx + dir;
    if (target < 0 || target >= activeForm.questions.length) return;
    const next = [...activeForm.questions];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    updateForm({ questions: next });
  };

  const duplicateQuestion = (idx: number) => {
    if (!activeForm) return;
    const q = activeForm.questions[idx];
    const copy: FormQuestion = { ...q, id: `q-${Date.now()}`, label: `${q.label} (Copy)` };
    const next = [...activeForm.questions];
    next.splice(idx + 1, 0, copy);
    updateForm({ questions: next });
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/forms/${id}`, { method: 'DELETE' });
    const next = forms.filter((f) => f.id !== id);
    setForms(next);
    if (activeId === id) setActiveId(next[0]?.id || '');
  };

  const toggleCheckboxPreview = (qId: string, opt: string) => {
    setPreviewAnswers((prev) => {
      const curr = Array.isArray(prev[qId]) ? (prev[qId] as string[]) : [];
      const next = curr.includes(opt) ? curr.filter((x) => x !== opt) : [...curr, opt];
      return { ...prev, [qId]: next };
    });
  };

  const handlePreviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm) return;
    setPreviewStatus('');
    try {
      await apiFetch(`/api/public/forms/${activeForm.slug}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers: previewAnswers }),
      });
      setPreviewAnswers({});
      setPreviewStatus('Test response submitted and recorded!');
      loadForms();
    } catch (err) {
      setPreviewStatus(err instanceof Error ? err.message : 'Submission error.');
    }
  };

  const exportCsv = () => {
    if (!activeForm) return;
    const headers = ['submitted_at', ...activeForm.questions.map((q) => q.label)];
    const rows = activeForm.responses.map((r) => [
      r.submitted_at,
      ...activeForm.questions.map((q) => {
        const val = r.answers[q.id];
        return JSON.stringify(Array.isArray(val) ? val.join('; ') : val ?? '');
      }),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${activeForm.slug}-responses.csv`;
    a.click();
  };

  const embedSnippet = activeForm
    ? `<iframe src="${window.location.origin}/forms/${activeForm.slug}" title="${activeForm.title}" width="100%" height="640" style="border:0;border-radius:12px;"></iframe>`
    : '';

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-[#F3F4F6] dark:bg-[#0D1017]">
      <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-3 flex flex-col gap-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded bg-[#03787C] text-white flex items-center justify-center">
              <ClipboardList className="w-3 h-3" />
            </span>
            <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              SOUL Forms
            </span>
          </div>
          <button type="button" onClick={() => handleCreate('feedback')} className="px-2.5 py-1 rounded-md bg-[#03787C] hover:bg-[#026164] text-white text-xs font-medium flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1 text-[11px]">
          <button type="button" onClick={() => handleCreate('feedback')} className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate">Survey</button>
          <button type="button" onClick={() => handleCreate('rsvp')} className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate">RSVP</button>
          <button type="button" onClick={() => handleCreate('bug')} className="px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate">Bug Form</button>
        </div>
        <div className="space-y-1 flex-1 overflow-y-auto">
          {forms.map((f) => (
            <div key={f.id} className={`px-3 py-2 rounded-lg flex items-center justify-between gap-2 ${activeId === f.id ? 'bg-teal-50/80 dark:bg-teal-950/30 ring-1 ring-inset ring-teal-500/25' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
              <button type="button" onClick={() => setActiveId(f.id)} className="flex-1 text-left min-w-0">
                <div className="text-xs font-semibold truncate">{f.title}</div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {f.responses.length}{f.max_responses ? ` / ${f.max_responses}` : ''} responses
                </div>
              </button>
              <button type="button" aria-label={`Delete ${f.title}`} onClick={() => handleDelete(f.id)} className="text-slate-400 hover:text-red-500">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </aside>

      <div className="flex-1 p-6 overflow-y-auto min-w-0">
        {!activeForm ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <ClipboardList className="w-10 h-10 text-slate-400 mb-3" />
            <p className="text-sm text-slate-500 mb-4">Create a form to collect structured responses.</p>
            <button type="button" onClick={() => handleCreate('feedback')} className="px-4 py-2 rounded-lg bg-[#03787C] text-white text-xs font-medium">
              Create Form
            </button>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex p-1 rounded-lg bg-slate-200/70 dark:bg-[#141821] border border-slate-200 dark:border-slate-800 text-xs">
                <button type="button" onClick={() => setTab('builder')} className={`px-3 py-1 rounded font-medium ${tab === 'builder' ? 'bg-white dark:bg-slate-800 text-[#03787C] dark:text-teal-300 shadow-xs' : ''}`}>Builder</button>
                <button type="button" onClick={() => setTab('preview')} className={`px-3 py-1 rounded font-medium flex items-center gap-1 ${tab === 'preview' ? 'bg-white dark:bg-slate-800 text-[#03787C] dark:text-teal-300 shadow-xs' : ''}`}>
                  <Eye className="w-3.5 h-3.5" /> Preview
                </button>
                <button type="button" onClick={() => setTab('responses')} className={`px-3 py-1 rounded font-medium ${tab === 'responses' ? 'bg-white dark:bg-slate-800 text-[#03787C] dark:text-teal-300 shadow-xs' : ''}`}>
                  Responses ({activeForm.responses.length})
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141821] cursor-pointer">
                  <input type="checkbox" checked={activeForm.published} onChange={(e) => updateForm({ published: e.target.checked })} />
                  <span>Published</span>
                </label>
                <button
                  type="button"
                  onClick={handleDuplicateForm}
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Files className="w-3.5 h-3.5" /> Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => setShowEmbedModal(true)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Code2 className="w-3.5 h-3.5" /> Embed
                </button>
                <a
                  href={`/forms/${activeForm.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141821] flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Public Link
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/forms/${activeForm.slug}`);
                    setCopiedSlug(activeForm.slug);
                    setTimeout(() => setCopiedSlug(''), 2000);
                  }}
                  style={{ backgroundColor: accent }}
                  className="px-3 py-1.5 rounded-md text-white font-medium"
                >
                  {copiedSlug === activeForm.slug ? 'Copied!' : 'Copy URL'}
                </button>
              </div>
            </div>

            {tab === 'builder' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-hidden">
                <div className="h-2" style={{ backgroundColor: accent }} />
                <div className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Theme Accent:</span>
                      <input
                        type="color"
                        aria-label="Form accent color"
                        value={accent}
                        onChange={(e) => updateForm({ theme_color: e.target.value })}
                        className="w-7 h-7 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-slate-500" htmlFor="max-resp-input">Response Cap (0 = unlimited):</label>
                      <input
                        id="max-resp-input"
                        type="number"
                        min={0}
                        value={activeForm.max_responses || 0}
                        onChange={(e) => updateForm({ max_responses: Math.max(0, Number(e.target.value)) })}
                        className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] tabular-nums"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={activeForm.title}
                    onChange={(e) => updateForm({ title: e.target.value })}
                    className="w-full font-display text-xl font-bold bg-transparent border-b border-slate-200 dark:border-slate-800 pb-2 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={activeForm.description}
                    onChange={(e) => updateForm({ description: e.target.value })}
                    placeholder="Form description"
                    className="w-full text-sm text-slate-600 dark:text-slate-400 bg-transparent focus:outline-none"
                  />

                  <div className="space-y-3">
                    {activeForm.questions.map((q, idx) => (
                      <div key={q.id} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={q.label}
                            onChange={(e) => {
                              const next = activeForm.questions.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item));
                              updateForm({ questions: next });
                            }}
                            className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-medium"
                          />
                          <select
                            value={q.type}
                            onChange={(e) => {
                              const nextType = e.target.value as FormQuestion['type'];
                              const next = activeForm.questions.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      type: nextType,
                                      options: QUESTION_TYPES_WITH_OPTIONS.has(nextType)
                                        ? item.options?.length
                                          ? item.options
                                          : ['Option 1', 'Option 2']
                                        : undefined,
                                    }
                                  : item
                              );
                              updateForm({ questions: next });
                            }}
                            className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                          >
                            <option value="short_text">Short Text</option>
                            <option value="long_text">Paragraph</option>
                            <option value="choice">Multiple Choice (Single)</option>
                            <option value="checkboxes">Checkboxes (Multi-Select)</option>
                            <option value="dropdown">Dropdown List</option>
                            <option value="rating">1–5 Rating</option>
                            <option value="date">Date</option>
                          </select>
                          <label className="flex items-center gap-1">
                            <input
                              type="checkbox"
                              checked={q.required}
                              onChange={(e) => {
                                const next = activeForm.questions.map((item, i) => (i === idx ? { ...item, required: e.target.checked } : item));
                                updateForm({ questions: next });
                              }}
                            />
                            Required
                          </label>
                          <button type="button" aria-label="Move question up" onClick={() => moveQuestion(idx, -1)} className="p-1 text-slate-400 hover:text-slate-700"><ArrowUp className="w-3.5 h-3.5" /></button>
                          <button type="button" aria-label="Move question down" onClick={() => moveQuestion(idx, 1)} className="p-1 text-slate-400 hover:text-slate-700"><ArrowDown className="w-3.5 h-3.5" /></button>
                          <button type="button" aria-label="Duplicate question" onClick={() => duplicateQuestion(idx)} className="p-1 text-slate-400 hover:text-slate-700"><Copy className="w-3.5 h-3.5" /></button>
                          <button
                            type="button"
                            aria-label="Remove question"
                            onClick={() => updateForm({ questions: activeForm.questions.filter((_, i) => i !== idx) })}
                            className="text-red-500 p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {QUESTION_TYPES_WITH_OPTIONS.has(q.type) && (
                          <input
                            type="text"
                            value={(q.options || []).join(', ')}
                            onChange={(e) => {
                              const next = activeForm.questions.map((item, i) =>
                                i === idx ? { ...item, options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } : item
                              );
                              updateForm({ questions: next });
                            }}
                            placeholder="Comma-separated options"
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateForm({
                        questions: [
                          ...activeForm.questions,
                          { id: `q-${Date.now()}`, label: 'New Question', type: 'short_text', required: false },
                        ],
                      })
                    }
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    + Add Question
                  </button>
                </div>
              </div>
            )}

            {tab === 'preview' && (
              <form onSubmit={handlePreviewSubmit} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] overflow-hidden">
                <div className="h-2" style={{ backgroundColor: accent }} />
                <div className="p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold">{activeForm.title}</h2>
                    <p className="text-xs text-slate-500 mt-1">{activeForm.description}</p>
                  </div>
                  {previewStatus && (
                    <div className="p-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-[#03787C] dark:text-teal-300 text-xs">
                      {previewStatus}
                    </div>
                  )}
                  <div className="space-y-4 text-xs">
                    {activeForm.questions.map((q) => (
                      <div key={q.id} className="space-y-1.5">
                        <label className="block font-semibold">
                          {q.label} {q.required && <span className="text-red-500">*</span>}
                        </label>
                        {q.type === 'short_text' && (
                          <input type="text" required={q.required} value={String(previewAnswers[q.id] || '')} onChange={(e) => setPreviewAnswers((p) => ({ ...p, [q.id]: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                        )}
                        {q.type === 'long_text' && (
                          <textarea rows={3} required={q.required} value={String(previewAnswers[q.id] || '')} onChange={(e) => setPreviewAnswers((p) => ({ ...p, [q.id]: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                        )}
                        {q.type === 'date' && (
                          <input type="date" required={q.required} value={String(previewAnswers[q.id] || '')} onChange={(e) => setPreviewAnswers((p) => ({ ...p, [q.id]: e.target.value }))} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]" />
                        )}
                        {q.type === 'dropdown' && (
                          <select
                            required={q.required}
                            value={String(previewAnswers[q.id] || '')}
                            onChange={(e) => setPreviewAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017]"
                          >
                            <option value="">Choose an option...</option>
                            {(q.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                          </select>
                        )}
                        {q.type === 'checkboxes' && (
                          <div className="space-y-1.5">
                            {(q.options || []).map((opt) => {
                              const arr = Array.isArray(previewAnswers[q.id]) ? (previewAnswers[q.id] as string[]) : [];
                              return (
                                <label key={opt} className="flex items-center gap-2 cursor-pointer">
                                  <input type="checkbox" checked={arr.includes(opt)} onChange={() => toggleCheckboxPreview(q.id, opt)} />
                                  <span>{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                        {q.type === 'rating' && (
                          <div className="flex gap-2">
                            {['1', '2', '3', '4', '5'].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setPreviewAnswers((p) => ({ ...p, [q.id]: n }))}
                                style={previewAnswers[q.id] === n ? { backgroundColor: accent, borderColor: accent } : undefined}
                                className={`w-9 h-9 rounded-lg border font-bold ${previewAnswers[q.id] === n ? 'text-white' : 'border-slate-300 dark:border-slate-700'}`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        )}
                        {q.type === 'choice' && (
                          <div className="space-y-1.5">
                            {(q.options || []).map((opt) => (
                              <label key={opt} className="flex items-center gap-2 cursor-pointer">
                                <input type="radio" name={q.id} value={opt} checked={previewAnswers[q.id] === opt} onChange={(e) => setPreviewAnswers((p) => ({ ...p, [q.id]: e.target.value }))} />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <button type="submit" style={{ backgroundColor: accent }} className="px-4 py-2 rounded-lg text-white text-xs font-medium">
                    Submit Test Response
                  </button>
                </div>
              </form>
            )}

            {tab === 'responses' && (
              <div className="space-y-4">
                {activeForm.responses.length > 0 && activeForm.questions.some((q) => QUESTION_TYPES_WITH_OPTIONS.has(q.type) || q.type === 'rating') && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeForm.questions
                      .filter((q) => QUESTION_TYPES_WITH_OPTIONS.has(q.type) || q.type === 'rating')
                      .map((q) => {
                        const buckets = q.type === 'rating' ? ['1', '2', '3', '4', '5'] : (q.options || []);
                        const total = activeForm.responses.length;
                        return (
                          <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-4 space-y-2.5 text-xs">
                            <div className="font-semibold">{q.label}</div>
                            {buckets.map((b) => {
                              const count = activeForm.responses.filter((r) => {
                                const ans = r.answers[q.id];
                                return Array.isArray(ans) ? ans.includes(b) : String(ans ?? '') === b;
                              }).length;
                              const pct = total ? Math.round((count / total) * 100) : 0;
                              return (
                                <div key={b} className="space-y-1">
                                  <div className="flex justify-between text-[11px] tabular-nums">
                                    <span>{q.type === 'rating' ? `Rating ${b}` : b}</span>
                                    <span className="text-slate-500">{count} ({pct}%)</span>
                                  </div>
                                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: accent }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141821] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <BarChart2 className="w-4 h-4 text-[#03787C]" />
                      <span>Submissions ({activeForm.responses.length} total)</span>
                    </div>
                    <button type="button" onClick={exportCsv} className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs flex items-center gap-1">
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                  </div>

                  {activeForm.responses.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">No submissions yet. Share the public form URL or test in Preview.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-[#181C26]">
                          <tr>
                            <th className="px-3 py-2">Submitted</th>
                            {activeForm.questions.map((q) => (
                              <th key={q.id} className="px-3 py-2">{q.label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {activeForm.responses.map((r) => (
                            <tr key={r.id}>
                              <td className="px-3 py-2 tabular-nums text-slate-500">{new Date(r.submitted_at).toLocaleString()}</td>
                              {activeForm.questions.map((q) => {
                                const val = r.answers[q.id];
                                return (
                                  <td key={q.id} className="px-3 py-2">
                                    {Array.isArray(val) ? val.join(', ') : String(val ?? '')}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Embed HTML Snippet Modal */}
      {showEmbedModal && activeForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161A24] p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Embed Form on Any Website</h3>
              <button type="button" onClick={() => setShowEmbedModal(false)} aria-label="Close embed modal"><X className="w-4 h-4" /></button>
            </div>
            <textarea
              readOnly
              rows={4}
              value={embedSnippet}
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1017] font-mono text-[11px]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowEmbedModal(false)} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Close</button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(embedSnippet);
                  setCopiedEmbed(true);
                  setTimeout(() => setCopiedEmbed(false), 1800);
                }}
                className="px-4 py-1.5 rounded bg-[#03787C] text-white font-medium"
              >
                {copiedEmbed ? 'Copied Embed HTML' : 'Copy Embed Code'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
