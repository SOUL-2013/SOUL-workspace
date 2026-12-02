import { GoogleGenAI } from '@google/genai';

export type PollinationsMode = 'chat' | 'write' | 'summarize' | 'formula' | 'slides' | 'email';
export type PollinationsModel = 'openai' | 'mistral' | 'llama' | 'searchgpt' | 'gemini';

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

const POLLINATIONS_TEXT_OPENAI_URL = 'https://text.pollinations.ai/openai';
const POLLINATIONS_TEXT_GET_BASE = 'https://text.pollinations.ai';
const POLLINATIONS_IMAGE_BASE = 'https://image.pollinations.ai/prompt';

const ALLOWED_TEXT_MODELS = new Set(['openai', 'mistral', 'llama', 'searchgpt']);
const ALLOWED_IMAGE_MODELS = new Set(['flux', 'turbo', 'flux-realism', 'flux-pro']);

export function buildPollinationsSystemPrompt(mode: string): string {
  const prompts: Record<string, string> = {
    write:
      'You are SOUL Writer Assistant inside SOUL WORKSPACE. Produce crisp, well-structured prose, sections, or outlines ready to insert into a professional document.',
    summarize:
      'You are SOUL Summarizer. Condense the provided content into clear executive bullet takeaways, key decisions, and actionable next steps.',
    formula:
      'You are SOUL Sheets Formula Specialist. Provide exact spreadsheet formulas using SUM, AVERAGE, COUNT, COUNTA, MAX, MIN, IF, IFS, AND, OR, NOT, SUMIF, COUNTIF, AVERAGEIF, ROUND, ROUNDUP, ROUNDDOWN, CONCAT, LEN, LEFT, RIGHT, MID, DATE, YEAR, MONTH, DAY, TODAY, NOW, VLOOKUP, HLOOKUP, XLOOKUP, INDEX, MATCH, IFERROR with brief step-by-step usage notes.',
    slides:
      'You are SOUL Slides Architect. Generate a structured slide-by-slide outline with clear slide titles (Slide 1:, Slide 2:, ...), 3-4 concise bullet points per slide, and speaker notes.',
    email:
      'You are SOUL Mail Composer. Draft polished, clear, professional emails including a concise Subject line and well-formatted body.',
    chat:
      'You are SOUL AI, the integrated workspace assistant for SOUL WORKSPACE (Soumadip Orbit Universal Labs). Be direct, accurate, structured, and helpful.',
  };
  return prompts[mode] || prompts.chat;
}

export function sanitizePollinationsModel(model?: string): string {
  const clean = String(model || 'openai').trim().toLowerCase();
  return ALLOWED_TEXT_MODELS.has(clean) ? clean : 'openai';
}

export function buildPollinationsMessages(input: {
  mode?: string;
  prompt: string;
  context?: string;
  customInstructions?: string;
  history?: ChatHistoryTurn[];
}): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const baseSys = buildPollinationsSystemPrompt(String(input.mode || 'chat'));
  const custom = String(input.customInstructions || '').trim().slice(0, 1200);
  const sys = custom ? `${baseSys}\n\nUser Custom Instructions:\n${custom}` : baseSys;
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: sys },
  ];

  if (Array.isArray(input.history)) {
    for (const turn of input.history.slice(-8)) {
      if (!turn || !turn.text || (turn.role !== 'user' && turn.role !== 'assistant')) continue;
      messages.push({
        role: turn.role,
        content: String(turn.text).slice(0, 3000),
      });
    }
  }

  const cleanContext = String(input.context || '').trim().slice(0, 5000);
  const cleanPrompt = String(input.prompt || '').trim().slice(0, 4000);
  const userContent = cleanContext
    ? `Workspace Context:\n${cleanContext}\n\nRequest:\n${cleanPrompt}`
    : cleanPrompt;

  messages.push({ role: 'user', content: userContent });
  return messages;
}

export function parsePollinationsTextResponse(rawBody: string): { text: string | null; isQueueError: boolean; errorMessage?: string } {
  const trimmed = String(rawBody || '').trim();
  if (!trimmed) {
    return { text: null, isQueueError: false, errorMessage: 'Empty response from Pollinations' };
  }

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        choices?: Array<{ message?: { content?: string }; text?: string }>;
        error?: { code?: string; message?: string } | string;
        status?: number;
      };
      if (parsed.error) {
        const msg =
          typeof parsed.error === 'string'
            ? parsed.error
            : parsed.error.message || parsed.error.code || 'Pollinations service unavailable';
        const isQueue = /limit|unavailable|429|503|retry/i.test(msg);
        return { text: null, isQueueError: isQueue, errorMessage: msg };
      }
      const content = parsed.choices?.[0]?.message?.content ?? parsed.choices?.[0]?.text;
      if (typeof content === 'string' && content.trim()) {
        return { text: content.trim(), isQueueError: false };
      }
    } catch {
      // Not valid JSON; treat as plain text below
    }
  }

  return { text: trimmed, isQueueError: false };
}

export function buildPollinationsImageEndpoint(
  prompt: string,
  options?: { width?: number; height?: number; model?: string; seed?: number }
): string {
  const cleanPrompt = String(prompt || '').trim().slice(0, 450);
  const width = Math.min(1280, Math.max(256, Number(options?.width || 1024)));
  const height = Math.min(1280, Math.max(256, Number(options?.height || 768)));
  const rawModel = String(options?.model || 'flux').trim().toLowerCase();
  const model = ALLOWED_IMAGE_MODELS.has(rawModel) ? rawModel : 'flux';
  const seed = Number.isFinite(options?.seed) ? Math.abs(Math.floor(Number(options?.seed))) : Math.floor(Math.random() * 999999);

  const url = new URL(`${POLLINATIONS_IMAGE_BASE}/${encodeURIComponent(cleanPrompt)}`);
  if (url.origin !== 'https://image.pollinations.ai') {
    throw new Error('Disallowed Pollinations image host');
  }
  url.searchParams.set('width', String(width));
  url.searchParams.set('height', String(height));
  url.searchParams.set('model', model);
  url.searchParams.set('seed', String(seed));
  url.searchParams.set('nologo', 'true');
  return url.toString();
}

export function buildResilientPollinationsTextFallback(
  mode: string,
  prompt: string,
  context?: string
): string {
  const topic = String(prompt || '').trim();
  const ctxLines = String(context || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (mode === 'formula') {
    const lower = topic.toLowerCase();
    if (lower.includes('if') || lower.includes('exceed') || lower.includes('budget')) {
      return [
        'Recommended SOUL Sheets Formula:',
        '```',
        '=IF(B2>C2, "Over Budget", "On Track")',
        '```',
        '',
        'Common variations:',
        '- Percentage variance: `=ROUND((B2-C2)/C2*100, 1)`',
        '- Total across range: `=SUM(B2:B20)`',
        '- Conditional average: `=AVERAGE(B2:B20)`',
      ].join('\n');
    }
    return [
      'SOUL Sheets Formula Reference:',
      '- Sum range: `=SUM(A2:A20)`',
      '- Average: `=AVERAGE(B2:B20)`',
      '- Conditional check: `=IF(A2>100, "Target Met", "Pending")`',
      '- Text join: `=CONCAT(A2, " — ", B2)`',
      '- Max / Min: `=MAX(C2:C20)` / `=MIN(C2:C20)`',
    ].join('\n');
  }

  if (mode === 'slides') {
    return [
      `Slide 1: ${topic.slice(0, 64) || 'Executive Overview'}`,
      '- Core objective and scope',
      '- Key team owners and timeline',
      '- Expected measurable outcomes',
      '',
      'Slide 2: Current Context & Insights',
      ...(ctxLines.length ? ctxLines.map((l) => `- ${l}`) : ['- Baseline metrics and stakeholder needs', '- Key opportunities and bottlenecks']),
      '',
      'Slide 3: Execution Roadmap',
      '- Phase 1: Architecture & kickoff',
      '- Phase 2: Implementation & QA validation',
      '- Phase 3: Rollout & continuous tracking',
      '',
      'Slide 4: Next Steps & Action Items',
      '- Confirm owners in SOUL Tasks',
      '- Schedule review checkpoint in SOUL Calendar',
    ].join('\n');
  }

  if (mode === 'email') {
    return [
      `Subject: ${topic.slice(0, 72) || 'Workspace Update & Next Steps'}`,
      '',
      'Hi Team,',
      '',
      `Following up regarding: ${topic}.`,
      ...(ctxLines.length ? ['', 'Key reference points:', ...ctxLines.map((l) => `- ${l}`)] : []),
      '',
      'Please review and share any updates or scheduling preferences by end of week so we can finalize next steps.',
      '',
      'Best regards,',
      'Workspace Team',
    ].join('\n');
  }

  if (mode === 'summarize') {
    const points = ctxLines.length
      ? ctxLines.map((l) => `- ${l}`)
      : [`- Focus topic: ${topic}`];
    return [
      'Executive Summary:',
      ...points,
      '',
      'Recommended Next Steps:',
      '- Assign owners and due dates in SOUL Tasks.',
      '- Capture follow-up notes in SOUL Writer or SOUL Notes.',
    ].join('\n');
  }

  if (mode === 'write') {
    return [
      `# ${topic.slice(0, 80) || 'Project Brief'}`,
      '',
      '## Overview',
      `This document outlines the goals, structure, and execution plan for: ${topic}.`,
      ...(ctxLines.length ? ['', '## Reference Context', ...ctxLines.map((l) => `- ${l}`)] : []),
      '',
      '## Key Deliverables & Timeline',
      '- Milestone 1: Discovery, requirements alignment, and initial draft.',
      '- Milestone 2: Cross-functional review and refinement.',
      '- Milestone 3: Final sign-off and workspace publication.',
    ].join('\n');
  }

  return [
    `Here is a structured workspace outline for "${topic}":`,
    ...(ctxLines.length ? ['', 'Referenced context:', ...ctxLines.map((l) => `- ${l}`)] : []),
    '',
    '1. Clarify scope, target outcomes, and stakeholders.',
    '2. Draft core content in SOUL Writer or model data in SOUL Sheets.',
    '3. Track milestones in SOUL Tasks and sync checkpoints on SOUL Calendar.',
  ].join('\n');
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generatePollinationsText(input: {
  mode?: string;
  prompt: string;
  context?: string;
  customInstructions?: string;
  model?: string;
  history?: ChatHistoryTurn[];
}): Promise<{
  text: string;
  provider: 'pollinations' | 'gemini' | 'pollinations-fallback';
  model: string;
  notice?: string;
}> {
  const mode = String(input.mode || 'chat');
  const requestedModel = String(input.model || 'openai').toLowerCase();

  // Optional Gemini direct path ONLY if user explicitly picked 'gemini' and server has GEMINI_API_KEY
  const geminiKey = process.env.GEMINI_API_KEY;
  const hasGemini = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
  if (requestedModel === 'gemini' && hasGemini) {
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const baseSys = buildPollinationsSystemPrompt(mode);
      const custom = String(input.customInstructions || '').trim().slice(0, 1200);
      const sysInst = custom ? `${baseSys}\n\nUser Custom Instructions:\n${custom}` : baseSys;
      const fullPrompt = input.context
        ? `Context:\n${String(input.context).slice(0, 6000)}\n\nRequest:\n${String(input.prompt)}`
        : String(input.prompt);
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: fullPrompt,
        config: { systemInstruction: sysInst },
      });
      if (response.text?.trim()) {
        return { text: response.text.trim(), provider: 'gemini', model: 'gemini-2.5-flash' };
      }
    } catch {
      // Fall through to Pollinations
    }
  }

  const pollinationsModel = sanitizePollinationsModel(requestedModel);
  const messages = buildPollinationsMessages(input);

  // Attempt 1 & 2: Pollinations OpenAI-compatible POST endpoint (zero API key)
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetchWithTimeout(
        POLLINATIONS_TEXT_OPENAI_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            model: pollinationsModel,
            messages,
            private: true,
          }),
        },
        11000
      );
      const raw = await resp.text();
      const parsed = parsePollinationsTextResponse(raw);
      if (resp.ok && parsed.text) {
        return {
          text: parsed.text,
          provider: 'pollinations',
          model: pollinationsModel,
        };
      }
      if (resp.status === 429 || resp.status === 503 || parsed.isQueueError) {
        if (attempt === 0) await sleep(800);
        continue;
      }
    } catch {
      if (attempt === 0) await sleep(500);
    }
  }

  // Attempt 3: Pollinations simple GET endpoint
  try {
    const sys = buildPollinationsSystemPrompt(mode);
    const shortPrompt = String(input.prompt).trim().slice(0, 1200);
    const getUrl = new URL(`${POLLINATIONS_TEXT_GET_BASE}/${encodeURIComponent(shortPrompt)}`);
    if (getUrl.origin === 'https://text.pollinations.ai') {
      getUrl.searchParams.set('model', pollinationsModel);
      getUrl.searchParams.set('system', sys.slice(0, 400));
      const resp = await fetchWithTimeout(getUrl.toString(), { method: 'GET' }, 9000);
      const raw = await resp.text();
      const parsed = parsePollinationsTextResponse(raw);
      if (resp.ok && parsed.text) {
        return {
          text: parsed.text,
          provider: 'pollinations',
          model: pollinationsModel,
        };
      }
    }
  } catch {
    // ignore and try optional Gemini or resilient local draft
  }

  // Optional Gemini fallback if configured
  if (hasGemini) {
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const sysInst = buildPollinationsSystemPrompt(mode);
      const fullPrompt = input.context
        ? `Context:\n${String(input.context).slice(0, 6000)}\n\nRequest:\n${String(input.prompt)}`
        : String(input.prompt);
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: fullPrompt,
        config: { systemInstruction: sysInst },
      });
      if (response.text?.trim()) {
        return { text: response.text.trim(), provider: 'gemini', model: 'gemini-2.5-flash' };
      }
    } catch {
      // ignore
    }
  }

  // Final resilient structured draft so UI remains responsive even if Pollinations public queue hits 503
  return {
    text: buildResilientPollinationsTextFallback(mode, input.prompt, input.context),
    provider: 'pollinations-fallback',
    model: pollinationsModel,
    notice: 'Pollinations public queue is experiencing high traffic right now; provided a structured starter draft. Click Regenerate or try again in a few seconds for a live Pollinations response.',
  };
}

export async function generatePollinationsImage(input: {
  prompt: string;
  width?: number;
  height?: number;
  model?: string;
}): Promise<{
  imageDataUrl: string | null;
  endpointUrl: string;
  provider: 'pollinations' | 'unavailable';
  notice?: string;
}> {
  const endpointUrl = buildPollinationsImageEndpoint(input.prompt, {
    width: input.width,
    height: input.height,
    model: input.model,
  });

  try {
    const resp = await fetchWithTimeout(endpointUrl, { method: 'GET' }, 18000);
    const ctype = String(resp.headers.get('content-type') || '').toLowerCase();
    if (resp.ok && ctype.startsWith('image/')) {
      const arr = await resp.arrayBuffer();
      if (arr.byteLength > 0 && arr.byteLength <= 8 * 1024 * 1024) {
        const base64 = Buffer.from(arr).toString('base64');
        return {
          imageDataUrl: `data:${ctype.split(';')[0]};base64,${base64}`,
          endpointUrl,
          provider: 'pollinations',
        };
      }
    }
    return {
      imageDataUrl: null,
      endpointUrl,
      provider: 'unavailable',
      notice: `Pollinations image queue returned HTTP ${resp.status}. Please retry in a few seconds.`,
    };
  } catch (err) {
    return {
      imageDataUrl: null,
      endpointUrl,
      provider: 'unavailable',
      notice: err instanceof Error ? `Pollinations image request timed out or failed: ${err.message}` : 'Image generation timed out.',
    };
  }
}
