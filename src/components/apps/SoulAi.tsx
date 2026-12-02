import React, { useState } from 'react';
import {
  Send,
  Copy,
  Check,
  FileText,
  NotebookPen,
  Plus,
  Compass,
  PenLine,
  ListChecks,
  Calculator,
  Presentation,
  MessageSquarePlus,
  Image as ImageIcon,
  Download,
  RefreshCw,
  Sparkles,
  Sliders,
  BookMarked,
  FolderOpen,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { SoulAppLogo } from '../common/SoulAppLogo';
import { SharedFilePickerModal, type SharedFileItem } from '../common/SharedFilePickerModal';

type AiMode = 'chat' | 'write' | 'summarize' | 'formula' | 'slides' | 'email' | 'image';
type AiModel = 'openai' | 'mistral' | 'searchgpt' | 'gemini';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  mode: string;
  provider?: string;
  model?: string;
  notice?: string;
  imageDataUrl?: string | null;
  imagePrompt?: string;
}

const MODES: Array<{ id: AiMode; label: string; shortLabel: string; placeholder: string; sample: string }> = [
  {
    id: 'chat',
    label: 'Auto Assistant',
    shortLabel: 'Auto',
    placeholder: 'Ask SOUL AI anything (powered by Pollinations — no API key needed)...',
    sample: 'Suggest a 4-step sprint plan for launching a product across a 20-person team.',
  },
  {
    id: 'write',
    label: 'Document Writing',
    shortLabel: 'Draft',
    placeholder: 'Describe the section, memo, or brief you want drafted...',
    sample: 'Draft an executive project kickoff memo covering milestones, owners, and risk mitigation.',
  },
  {
    id: 'summarize',
    label: 'Summarizer',
    shortLabel: 'Summarize',
    placeholder: 'Paste text or notes to condense into executive bullets...',
    sample: 'Summarize the loaded workspace context into 5 executive takeaways and next action items.',
  },
  {
    id: 'formula',
    label: 'Spreadsheet Formulas',
    shortLabel: 'Formulas',
    placeholder: 'Describe the calculation you need in SOUL Sheets...',
    sample: 'Write an IF formula that returns "Over Budget" when B2 exceeds C2, else "On Track".',
  },
  {
    id: 'slides',
    label: 'Presentation Outline',
    shortLabel: 'Slides',
    placeholder: 'Enter topic and audience for a slide-by-slide outline...',
    sample: 'Create a 5-slide quarterly product review deck outline with concise bullet points.',
  },
  {
    id: 'email',
    label: 'Email Drafting',
    shortLabel: 'Email',
    placeholder: 'Describe the recipient, tone, and purpose of your email...',
    sample: 'Write a polite follow-up email requesting feedback on our Q2 architecture proposal.',
  },
  {
    id: 'image',
    label: 'Image Studio (Flux)',
    shortLabel: 'Image',
    placeholder: 'Describe an image or presentation illustration to generate with Pollinations...',
    sample: 'Minimalist isometric blue architectural glass workspace in daylight, clean editorial style',
  },
];

const PROMPT_LIBRARY: Array<{ category: string; title: string; mode: AiMode; prompt: string }> = [
  {
    category: 'Executive',
    title: 'Quarterly Business Review',
    mode: 'write',
    prompt: 'Draft a crisp 1-page Quarterly Business Review summarizing KPIs, key wins, top risks, and Q+1 priorities.',
  },
  {
    category: 'Sheets',
    title: 'Margin & Variance Formulas',
    mode: 'formula',
    prompt: 'Provide SOUL Sheets formulas for Gross Margin %, Budget Variance %, and a dynamic IF status label.',
  },
  {
    category: 'Presentations',
    title: 'Investor Pitch Deck (6 Slides)',
    mode: 'slides',
    prompt: 'Generate a 6-slide executive pitch deck covering Problem, Solution, Traction, Business Model, Roadmap, and Ask.',
  },
  {
    category: 'Engineering',
    title: 'Incident Postmortem Brief',
    mode: 'write',
    prompt: 'Write a blameless engineering incident postmortem template with Timeline, Root Cause, Impact, and Action Items.',
  },
  {
    category: 'Communication',
    title: 'Client Launch Update Email',
    mode: 'email',
    prompt: 'Draft an executive customer email announcing our v1 platform launch with clear onboarding next steps.',
  },
];

const INSTRUCTIONS_KEY = 'soul_ai_custom_instructions';

export function SoulAi() {
  const { user, systemConfig } = useAuth();
  const [mode, setMode] = useState<AiMode>('chat');
  const [model, setModel] = useState<AiModel>('openai');
  const [prompt, setPrompt] = useState('');
  const [context, setContext] = useState('');
  const [customInstructions, setCustomInstructions] = useState(() => localStorage.getItem(INSTRUCTIONS_KEY) || '');
  const [showInstructionsModal, setShowInstructionsModal] = useState(false);
  const [showPromptLibrary, setShowPromptLibrary] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [contextDrawerOpen, setContextDrawerOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [savedNotice, setSavedNotice] = useState<{ idx: number; label: string } | null>(null);

  const firstName = user?.display_name?.split(' ')[0] || 'there';

  const submitPrompt = async (overridePrompt?: string, overrideMode?: AiMode) => {
    const activePrompt = (overridePrompt ?? prompt).trim();
    const chosenMode = overrideMode ?? mode;
    if (!activePrompt || loading) return;
    setError('');

    const historySnapshot = messages
      .filter((m) => !m.imageDataUrl)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { role: 'user', text: activePrompt, mode: chosenMode }]);
    if (!overridePrompt) setPrompt('');
    setLoading(true);

    try {
      if (chosenMode === 'image') {
        const res = await apiFetch<{
          imageDataUrl: string | null;
          endpointUrl: string;
          provider: string;
          notice?: string;
        }>('/api/ai/image', {
          method: 'POST',
          body: JSON.stringify({ prompt: activePrompt, width: 1024, height: 768, model: 'flux' }),
        });
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: res.imageDataUrl
              ? `Generated image for: "${activePrompt}"`
              : res.notice || 'Pollinations image queue is temporarily busy. Try regenerating in a few seconds.',
            mode: 'image',
            provider: res.provider,
            model: 'flux',
            notice: res.notice,
            imageDataUrl: res.imageDataUrl,
            imagePrompt: activePrompt,
          },
        ]);
      } else {
        const res = await apiFetch<{
          text: string;
          provider?: string;
          model?: string;
          notice?: string;
        }>('/api/ai/assist', {
          method: 'POST',
          body: JSON.stringify({
            mode: chosenMode,
            prompt: activePrompt,
            context,
            customInstructions,
            model,
            history: historySnapshot,
          }),
        });
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: res.text,
            mode: chosenMode,
            provider: res.provider || 'pollinations',
            model: res.model || model,
            notice: res.notice,
          },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SOUL AI request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPrompt();
  };

  const loadContextFromDoc = async () => {
    setAttachMenuOpen(false);
    const res = await apiFetch<{ documents: Array<{ title: string; content_html: string }> }>('/api/docs');
    const first = res.documents[0];
    if (first) {
      const plain = first.content_html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      setContext(`[SOUL Writer: ${first.title}]\n${plain.slice(0, 3000)}`);
      setContextDrawerOpen(true);
    }
  };

  const loadContextFromNote = async () => {
    setAttachMenuOpen(false);
    const res = await apiFetch<{ notes: Array<{ title: string; content_html: string }> }>('/api/notes');
    const first = res.notes[0];
    if (first) {
      const plain = first.content_html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      setContext(`[SOUL Notes: ${first.title}]\n${plain.slice(0, 3000)}`);
      setContextDrawerOpen(true);
    }
  };

  const handlePickedWorkspaceFile = async (item: SharedFileItem) => {
    let preview = item.content_preview || item.subtitle || '';
    if (item.app === 'writer') {
      const res = await apiFetch<{ documents: Array<{ id: string; content_html: string }> }>('/api/docs');
      const doc = res.documents.find((d) => d.id === item.id);
      if (doc) preview = doc.content_html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    } else if (item.app === 'notes') {
      const res = await apiFetch<{ notes: Array<{ id: string; content_html: string }> }>('/api/notes');
      const note = res.notes.find((n) => n.id === item.id);
      if (note) preview = note.content_html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    setContext(`[${item.app.toUpperCase()}: ${item.title}]\n${preview.slice(0, 3500)}`);
    setContextDrawerOpen(true);
  };

  const saveToWriterDoc = async (text: string, idx: number) => {
    const html = text
      .split('\n\n')
      .map((p) => `<p>${p.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`)
      .join('');
    await apiFetch('/api/docs', {
      method: 'POST',
      body: JSON.stringify({
        title: `AI Draft (${new Date().toLocaleDateString()})`,
        content_html: html,
      }),
    });
    setSavedNotice({ idx, label: 'Saved to SOUL Writer' });
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const saveToNote = async (text: string, idx: number) => {
    const html = `<p>${text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`;
    await apiFetch('/api/notes', {
      method: 'POST',
      body: JSON.stringify({
        notebook: 'SOUL AI',
        section: 'Generated Drafts',
        title: `AI Note (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
        content_html: html,
      }),
    });
    setSavedNotice({ idx, label: 'Saved to SOUL Notes' });
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const saveToSlidesDeck = async (text: string, idx: number) => {
    const blocks = text
      .split(/\n(?=Slide\s+\d+:|#{1,2}\s)/i)
      .map((b) => b.trim())
      .filter(Boolean)
      .slice(0, 8);
    const slides = (blocks.length ? blocks : [text]).map((block, sIdx) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      const heading = (lines[0] || `Slide ${sIdx + 1}`).replace(/^#+\s*/, '');
      const body = lines.slice(1).join('\n') || 'Key talking points';
      return {
        id: crypto.randomUUID(),
        layout: sIdx === 0 ? 'title' : 'content',
        background: sIdx === 0 ? '#0f172a' : '#1e293b',
        transition: 'fade',
        notes: '',
        elements: [
          { id: crypto.randomUUID(), type: 'text', x: 70, y: 80, w: 740, h: 65, text: heading, fontSize: sIdx === 0 ? 34 : 26, color: '#ffffff', bold: true },
          { id: crypto.randomUUID(), type: 'text', x: 70, y: 165, w: 740, h: 250, text: body, fontSize: 17, color: '#e2e8f0', bold: false },
        ],
      };
    });
    await apiFetch('/api/slides', {
      method: 'POST',
      body: JSON.stringify({
        title: `AI Deck (${new Date().toLocaleDateString()})`,
        theme: 'cobalt',
        slides,
      }),
    });
    setSavedNotice({ idx, label: 'Created Slides Deck' });
    setTimeout(() => setSavedNotice(null), 2200);
  };

  const activeMode = MODES.find((m) => m.id === mode)!;

  const quickChips: Array<{ id: AiMode; label: string; icon: React.ComponentType<{ className?: string }>; prompt: string }> = [
    { id: 'chat', label: 'Explore', icon: Compass, prompt: MODES[0].sample },
    { id: 'write', label: 'Draft Doc', icon: PenLine, prompt: MODES[1].sample },
    { id: 'summarize', label: 'Summarize', icon: ListChecks, prompt: MODES[2].sample },
    { id: 'formula', label: 'Formulas', icon: Calculator, prompt: MODES[3].sample },
    { id: 'slides', label: 'Slides Deck', icon: Presentation, prompt: MODES[4].sample },
    { id: 'image', label: 'Generate Image', icon: ImageIcon, prompt: MODES[6].sample },
  ];

  const renderComposerCard = () => (
    <form
      onSubmit={handleAsk}
      className="w-full max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#1F1F1F] shadow-lg p-3 transition-shadow focus-within:ring-2 focus-within:ring-[#0078D4]/40 relative"
    >
      <textarea
        rows={2}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            submitPrompt();
          }
        }}
        placeholder={activeMode.placeholder}
        className="w-full px-2 py-1.5 bg-transparent text-sm resize-none focus:outline-none placeholder:text-slate-400"
      />
      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 relative">
          <button
            type="button"
            aria-label="Attach workspace context"
            onClick={() => setAttachMenuOpen((v) => !v)}
            className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-[#2B2B2B] flex items-center justify-center text-slate-600 dark:text-slate-300"
          >
            <Plus className="w-4 h-4" />
          </button>

          {attachMenuOpen && (
            <div className="absolute left-0 bottom-10 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#262626] shadow-xl py-1.5 z-30 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAttachMenuOpen(false);
                  setPickerOpen(true);
                }}
                className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 font-medium"
              >
                <FolderOpen className="w-3.5 h-3.5 text-[#0078D4]" />
                <span>Browse All Workspace Files...</span>
              </button>
              <button
                type="button"
                onClick={loadContextFromDoc}
                className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <FileText className="w-3.5 h-3.5 text-[#185ABD]" />
                <span>Attach Latest Writer Doc</span>
              </button>
              <button
                type="button"
                onClick={loadContextFromNote}
                className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
              >
                <NotebookPen className="w-3.5 h-3.5 text-[#7719AA]" />
                <span>Attach Latest Note</span>
              </button>
            </div>
          )}

          <select
            aria-label="Assistant mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as AiMode)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-[#282828] text-xs font-medium focus:outline-none"
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          {mode !== 'image' && (
            <select
              aria-label="AI Engine"
              value={model}
              onChange={(e) => setModel(e.target.value as AiModel)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F8F9FA] dark:bg-[#282828] text-xs font-medium focus:outline-none"
            >
              <option value="openai">Pollinations OpenAI (No Key)</option>
              <option value="mistral">Pollinations Mistral</option>
              <option value="searchgpt">Pollinations SearchGPT</option>
              {systemConfig.capabilities.geminiConfigured && (
                <option value="gemini">Gemini 2.5 Flash</option>
              )}
            </select>
          )}

          {context && (
            <span className="text-[11px] font-medium text-[#0078D4] dark:text-blue-400 px-2">
              Context attached
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          aria-label="Send message"
          className="px-4 py-1.5 rounded-lg bg-[#0078D4] hover:bg-[#106EBE] disabled:opacity-45 text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          {mode === 'image' ? <ImageIcon className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
          <span>{loading ? 'Generating...' : mode === 'image' ? 'Generate' : 'Ask'}</span>
        </button>
      </div>
    </form>
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 bg-white dark:bg-[#141414]">
      {/* Mobile Compact Copilot Header + Mode Switcher */}
      <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#1A1A1A] px-3 py-2 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <SoulAppLogo id="ai" size={22} />
            <span className="font-display text-xs font-semibold truncate">SOUL AI</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPromptLibrary(true)}
              aria-label="Open Prompt Library"
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] text-[11px] font-medium flex items-center gap-1"
            >
              <BookMarked className="w-3 h-3 text-[#0078D4]" /> Prompts
            </button>
            <button
              type="button"
              onClick={() => setShowInstructionsModal(true)}
              aria-label="Open Custom Instructions"
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] text-[11px] font-medium flex items-center gap-1"
            >
              <Sliders className="w-3 h-3 text-[#0078D4]" /> Rules
            </button>
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError('');
                setPrompt('');
              }}
              aria-label="New AI chat"
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] text-[11px] font-medium flex items-center gap-1"
            >
              <MessageSquarePlus className="w-3 h-3" /> New
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap shrink-0 transition ${
                mode === m.id
                  ? 'bg-[#0078D4] text-white'
                  : 'bg-white dark:bg-[#242424] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop Copilot Left Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 border-r border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#1A1A1A] p-3.5 space-y-4 shrink-0 overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <SoulAppLogo id="ai" size={26} />
            <div className="min-w-0">
              <span className="font-display text-sm font-semibold block leading-tight truncate">SOUL AI</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">Pollinations · Active</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError('');
              setPrompt('');
            }}
            title="New chat"
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] hover:border-[#0078D4] text-xs font-medium whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <nav className="space-y-0.5 text-xs">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`w-full text-left px-3 py-2 rounded-lg font-medium transition flex items-center justify-between ${
                mode === m.id
                  ? 'bg-[#EFF6FC] dark:bg-[#0078D4]/20 text-[#0078D4] dark:text-blue-300 ring-1 ring-inset ring-blue-500/20'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-[#242424]'
              }`}
            >
              <span>{m.label}</span>
              {m.id === 'image' && <ImageIcon className="w-3.5 h-3.5 opacity-70" />}
            </button>
          ))}
        </nav>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => setShowPromptLibrary(true)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] hover:border-[#0078D4] flex items-center justify-between font-medium"
          >
            <span className="flex items-center gap-2"><BookMarked className="w-3.5 h-3.5 text-[#0078D4]" /> Prompt Library</span>
            <span className="text-[11px] text-slate-400">{PROMPT_LIBRARY.length}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowInstructionsModal(true)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] hover:border-[#0078D4] flex items-center justify-between font-medium"
          >
            <span className="flex items-center gap-2"><Sliders className="w-3.5 h-3.5 text-[#0078D4]" /> Custom Instructions</span>
            {customInstructions && <span className="w-2 h-2 rounded-full bg-[#0078D4]" />}
          </button>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => setContextDrawerOpen((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <span>Workspace Context</span>
            <span className="text-[11px] text-[#0078D4]">{contextDrawerOpen ? 'Hide' : 'Edit'}</span>
          </button>
          {(contextDrawerOpen || Boolean(context)) && (
            <>
              <div className="flex gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="flex-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] hover:border-[#0078D4] flex items-center justify-center gap-1"
                >
                  <FolderOpen className="w-3 h-3 text-[#0078D4]" /> Pick File
                </button>
                <button
                  type="button"
                  onClick={loadContextFromDoc}
                  className="flex-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] hover:border-[#0078D4] flex items-center justify-center gap-1"
                >
                  <FileText className="w-3 h-3 text-[#185ABD]" /> Doc
                </button>
                <button
                  type="button"
                  onClick={loadContextFromNote}
                  className="flex-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#242424] hover:border-[#0078D4] flex items-center justify-center gap-1"
                >
                  <NotebookPen className="w-3 h-3 text-[#7719AA]" /> Note
                </button>
              </div>
              <textarea
                rows={4}
                value={context}
                onChange={(e) => setContext(e.target.value)}
                placeholder="Paste excerpts or load a workspace file above..."
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141414] text-xs focus:outline-none"
              />
            </>
          )}
        </div>
      </aside>

      {/* Main Copilot Canvas */}
      <div className="flex-1 flex flex-col min-w-0">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 max-w-3xl w-full mx-auto space-y-6">
            <div className="flex flex-col items-center text-center gap-3">
              <SoulAppLogo id="ai" size={48} />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-balance">
                Hi {firstName}, what can I help you build?
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#0078D4]" />
                <span>Powered by Pollinations AI — ready to write, analyze, formulate, and generate images with zero API key setup.</span>
              </p>
            </div>

            {renderComposerCard()}

            <div className="flex flex-wrap items-center justify-center gap-2">
              {quickChips.map((chip) => {
                const ChipIcon = chip.icon;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      setMode(chip.id);
                      setPrompt(chip.prompt);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#F8F9FA] dark:bg-[#1F1F1F] hover:border-[#0078D4] hover:bg-white dark:hover:bg-[#282828] text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <ChipIcon className="w-3.5 h-3.5 text-[#0078D4] dark:text-blue-400" />
                    <span>{chip.label}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="w-full max-w-2xl p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs">
                {error}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`max-w-3xl mx-auto rounded-xl p-4 text-sm ${
                    m.role === 'user'
                      ? 'bg-[#0078D4] text-white'
                      : 'bg-[#F8F9FA] dark:bg-[#1F1F1F] border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {m.imageDataUrl && (
                    <div className="mb-3 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                      <img
                        src={m.imageDataUrl}
                        alt={m.imagePrompt || 'Pollinations generated illustration'}
                        className="w-full max-h-[380px] object-contain mx-auto"
                      />
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                  {m.notice && (
                    <div className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 rounded-md px-2.5 py-1.5">
                      {m.notice}
                    </div>
                  )}
                  {m.role === 'assistant' && (
                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-3">
                        {!m.imageDataUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(m.text);
                                setCopiedIdx(i);
                                setTimeout(() => setCopiedIdx(null), 1500);
                              }}
                              className="hover:text-[#0078D4] flex items-center gap-1"
                            >
                              {copiedIdx === i ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                              <span>{copiedIdx === i ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button type="button" onClick={() => saveToWriterDoc(m.text, i)} className="hover:text-[#185ABD] flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5" /> Save to Writer
                            </button>
                            <button type="button" onClick={() => saveToNote(m.text, i)} className="hover:text-[#7719AA] flex items-center gap-1">
                              <NotebookPen className="w-3.5 h-3.5" /> Save to Note
                            </button>
                            <button type="button" onClick={() => saveToSlidesDeck(m.text, i)} className="hover:text-[#C43E1C] flex items-center gap-1">
                              <Presentation className="w-3.5 h-3.5" /> Create Deck
                            </button>
                          </>
                        )}
                        {m.imageDataUrl && (
                          <a href={m.imageDataUrl} download={`soul-ai-image-${i + 1}.png`} className="hover:text-[#0078D4] flex items-center gap-1 font-medium text-[#0078D4]">
                            <Download className="w-3.5 h-3.5" /> Download Image
                          </a>
                        )}
                        {i > 0 && messages[i - 1]?.role === 'user' && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => submitPrompt(messages[i - 1].text, m.mode as AiMode)}
                            className="hover:text-[#0078D4] flex items-center gap-1"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Regenerate
                          </button>
                        )}
                        {savedNotice?.idx === i && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">{savedNotice.label}</span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono opacity-75">
                        {m.provider === 'gemini' ? 'Gemini' : 'Pollinations'} · {m.model || 'openai'}
                      </span>
                    </div>
                  )}
                </div>
              ))}
              {error && (
                <div className="max-w-3xl mx-auto p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs">
                  {error}
                </div>
              )}
            </div>
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-[#F8F9FA] dark:bg-[#141414]">
              {renderComposerCard()}
            </div>
          </>
        )}
      </div>

      {/* Custom Instructions Modal */}
      {showInstructionsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E1E1E] p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">Custom AI Instructions</h3>
              <button type="button" onClick={() => setShowInstructionsModal(false)} aria-label="Close custom instructions"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-slate-500">Define persistent persona, tone, or formatting preferences applied to all SOUL AI prompts.</p>
            <textarea
              rows={4}
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g. Answer concisely in executive bullet points with metric targets..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#141414]"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setCustomInstructions(''); localStorage.removeItem(INSTRUCTIONS_KEY); }} className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700">Clear</button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem(INSTRUCTIONS_KEY, customInstructions);
                  setShowInstructionsModal(false);
                }}
                className="px-4 py-1.5 rounded bg-[#0078D4] text-white font-medium"
              >
                Save Instructions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Library Modal */}
      {showPromptLibrary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1E1E1E] p-5 space-y-3 text-xs shadow-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm">SOUL AI Prompt Library</h3>
              <button type="button" onClick={() => setShowPromptLibrary(false)} aria-label="Close prompt library"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {PROMPT_LIBRARY.map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setMode(item.mode);
                    setPrompt(item.prompt);
                    setShowPromptLibrary(false);
                  }}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-[#0078D4] bg-slate-50 dark:bg-[#141414] space-y-1"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{item.title} · <span className="text-[#0078D4]">{item.category}</span></div>
                  <div className="text-slate-500">{item.prompt}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <SharedFilePickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={handlePickedWorkspaceFile}
        title="Load Workspace Context into SOUL AI"
      />
    </div>
  );
}
