import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPollinationsImageEndpoint,
  buildPollinationsMessages,
  buildPollinationsSystemPrompt,
  buildResilientPollinationsTextFallback,
  parsePollinationsTextResponse,
  sanitizePollinationsModel,
} from './pollinations.ts';

test('buildPollinationsSystemPrompt returns mode-specific instructions', () => {
  assert.match(buildPollinationsSystemPrompt('formula'), /Formula Specialist/);
  assert.match(buildPollinationsSystemPrompt('slides'), /Slides Architect/);
  assert.match(buildPollinationsSystemPrompt('unknown'), /SOUL AI/);
});

test('sanitizePollinationsModel allows known models and falls back safely', () => {
  assert.equal(sanitizePollinationsModel('Mistral'), 'mistral');
  assert.equal(sanitizePollinationsModel('searchgpt'), 'searchgpt');
  assert.equal(sanitizePollinationsModel('arbitrary-injection'), 'openai');
});

test('buildPollinationsMessages includes system, capped history, context and prompt', () => {
  const msgs = buildPollinationsMessages({
    mode: 'write',
    prompt: 'Draft an abstract',
    context: 'Q3 Roadmap goals',
    history: [
      { role: 'user', text: 'Hello' },
      { role: 'assistant', text: 'Hi there' },
    ],
  });
  assert.equal(msgs.length, 4);
  assert.equal(msgs[0].role, 'system');
  assert.equal(msgs[1].role, 'user');
  assert.equal(msgs[2].role, 'assistant');
  assert.match(msgs[3].content, /Q3 Roadmap goals/);
  assert.match(msgs[3].content, /Draft an abstract/);
});

test('parsePollinationsTextResponse handles OpenAI JSON, plain text, and Classic queue errors', () => {
  const okJson = parsePollinationsTextResponse(
    JSON.stringify({ choices: [{ message: { content: '  Generated reply  ' } }] })
  );
  assert.equal(okJson.text, 'Generated reply');
  assert.equal(okJson.isQueueError, false);

  const errJson = parsePollinationsTextResponse(
    JSON.stringify({ error: { code: 'SERVICE_UNAVAILABLE', message: 'The Classic API is at its limit right now. Retry after 10s.' } })
  );
  assert.equal(errJson.text, null);
  assert.equal(errJson.isQueueError, true);

  const plain = parsePollinationsTextResponse('Direct text completion');
  assert.equal(plain.text, 'Direct text completion');
  assert.equal(plain.isQueueError, false);
});

test('buildPollinationsImageEndpoint enforces image.pollinations.ai origin and safe bounds', () => {
  const urlStr = buildPollinationsImageEndpoint('minimalist blue glass desk', {
    width: 9999,
    height: 10,
    model: 'evil-model',
    seed: 42,
  });
  const parsed = new URL(urlStr);
  assert.equal(parsed.origin, 'https://image.pollinations.ai');
  assert.equal(parsed.searchParams.get('width'), '1280');
  assert.equal(parsed.searchParams.get('height'), '256');
  assert.equal(parsed.searchParams.get('model'), 'flux');
  assert.equal(parsed.searchParams.get('seed'), '42');
  assert.equal(parsed.searchParams.get('nologo'), 'true');
});

test('buildResilientPollinationsTextFallback generates structured output per mode', () => {
  const formula = buildResilientPollinationsTextFallback('formula', 'IF budget exceeds target');
  assert.match(formula, /=IF\(/);

  const slides = buildResilientPollinationsTextFallback('slides', 'Launch Review');
  assert.match(slides, /Slide 1:/);
});
