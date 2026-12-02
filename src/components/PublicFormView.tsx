import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { FormQuestion } from './apps/SoulForms';

interface PublicFormPayload {
  title: string;
  description: string;
  theme_color?: string;
  max_responses?: number;
  responseCount?: number;
  questions: FormQuestion[];
}

export function PublicFormView({ slug }: { slug: string }) {
  const [form, setForm] = useState<PublicFormPayload | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ form: PublicFormPayload }>(`/api/public/forms/${slug}`)
      .then((res) => setForm(res.form))
      .catch((err) => setError(err instanceof Error ? err.message : 'Form not found.'));
  }, [slug]);

  const toggleCheckbox = (qId: string, opt: string) => {
    setAnswers((prev) => {
      const curr = Array.isArray(prev[qId]) ? (prev[qId] as string[]) : [];
      const next = curr.includes(opt) ? curr.filter((x) => x !== opt) : [...curr, opt];
      return { ...prev, [qId]: next };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/api/public/forms/${slug}/submit`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    }
  };

  const accent = form?.theme_color || '#0078D4';
  const limitReached = Boolean(
    form?.max_responses && form.max_responses > 0 && (form.responseCount || 0) >= form.max_responses
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-12 px-4">
      <div className="max-w-xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
        <div className="h-2" style={{ backgroundColor: accent }} />
        <div className="p-8 space-y-6">
          <div className="text-xs font-semibold" style={{ color: accent }}>SOUL FORMS</div>
          {error && <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 text-sm">{error}</div>}
          {submitted ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h2 className="font-display text-xl font-bold">Response Recorded</h2>
              <p className="text-sm text-slate-500">Thank you for completing this SOUL Form.</p>
            </div>
          ) : form ? (
            limitReached ? (
              <div className="py-8 text-center space-y-2">
                <h1 className="font-display text-xl font-bold">{form.title}</h1>
                <p className="text-sm text-slate-500">This form has reached its maximum response limit and is no longer accepting submissions.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <h1 className="font-display text-2xl font-bold">{form.title}</h1>
                  {form.description && <p className="text-sm text-slate-500 mt-1">{form.description}</p>}
                </div>
                {form.questions.map((q) => (
                  <div key={q.id} className="space-y-1.5">
                    <label className="block text-sm font-medium">
                      {q.label} {q.required && <span className="text-red-500">*</span>}
                    </label>
                    {q.type === 'long_text' ? (
                      <textarea
                        required={q.required}
                        rows={3}
                        value={String(answers[q.id] || '')}
                        onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    ) : q.type === 'choice' ? (
                      <div className="space-y-1.5 text-sm">
                        {(q.options || []).map((opt) => (
                          <label key={opt} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name={q.id}
                              required={q.required}
                              value={opt}
                              checked={answers[q.id] === opt}
                              onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    ) : q.type === 'dropdown' ? (
                      <select
                        required={q.required}
                        value={String(answers[q.id] || '')}
                        onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                      >
                        <option value="">Select an option...</option>
                        {(q.options || []).map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : q.type === 'checkboxes' ? (
                      <div className="space-y-1.5 text-sm">
                        {(q.options || []).map((opt) => {
                          const arr = Array.isArray(answers[q.id]) ? (answers[q.id] as string[]) : [];
                          return (
                            <label key={opt} className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={arr.includes(opt)}
                                onChange={() => toggleCheckbox(q.id, opt)}
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : q.type === 'rating' ? (
                      <div className="flex gap-2">
                        {['1', '2', '3', '4', '5'].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setAnswers((p) => ({ ...p, [q.id]: n }))}
                            style={answers[q.id] === n ? { backgroundColor: accent, borderColor: accent } : undefined}
                            className={`w-10 h-10 rounded-lg border font-bold text-sm ${
                              answers[q.id] === n ? 'text-white' : 'border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <input
                        type={q.type === 'date' ? 'date' : 'text'}
                        required={q.required}
                        value={String(answers[q.id] || '')}
                        onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    )}
                  </div>
                ))}
                <button
                  type="submit"
                  style={{ backgroundColor: accent }}
                  className="w-full py-2.5 rounded-lg text-white font-medium text-sm"
                >
                  Submit Response
                </button>
              </form>
            )
          ) : (
            <div className="py-8 text-center text-sm text-slate-500">Loading form...</div>
          )}
        </div>
      </div>
    </div>
  );
}
