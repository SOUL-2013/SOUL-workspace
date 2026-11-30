import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { FormQuestion } from './apps/SoulForms';

export function PublicFormView({ slug }: { slug: string }) {
  const [form, setForm] = useState<{ title: string; description: string; questions: FormQuestion[] } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ form: { title: string; description: string; questions: FormQuestion[] } }>(`/api/public/forms/${slug}`)
      .then((res) => setForm(res.form))
      .catch((err) => setError(err instanceof Error ? err.message : 'Form not found.'));
  }, [slug]);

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

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-12 px-4">
      <div className="max-w-xl mx-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm space-y-6">
        <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">SOUL FORMS</div>
        {error && <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 text-sm">{error}</div>}
        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <h2 className="font-display text-xl font-bold">Response Recorded</h2>
            <p className="text-sm text-slate-500">Thank you for completing this SOUL Form.</p>
          </div>
        ) : form ? (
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
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                ) : q.type === 'choice' ? (
                  <select
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="">Select an option...</option>
                    {(q.options || []).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : q.type === 'rating' ? (
                  <select
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="">Rate 1–5</option>
                    {['1', '2', '3', '4', '5'].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={q.type === 'date' ? 'date' : 'text'}
                    required={q.required}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                )}
              </div>
            ))}
            <button type="submit" className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm">
              Submit Response
            </button>
          </form>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500">Loading form...</div>
        )}
      </div>
    </div>
  );
}
