import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeEmailHtml, stripHtmlToText } from './htmlSanitizer.ts';

describe('sanitizeEmailHtml', () => {
  it('removes script, iframe, and inline event handlers while keeping safe tags', () => {
    const dirty =
      '<p>Hello <b>Team</b></p><script>alert("xss")</script><iframe src="https://evil.test"></iframe><img src="x" onerror="fetch(\'/steal\')">';
    const out = sanitizeEmailHtml(dirty);
    assert.ok(out.includes('<p>Hello <b>Team</b></p>'));
    assert.ok(!out.includes('<script'));
    assert.ok(!out.includes('<iframe'));
    assert.ok(!out.includes('onerror'));
  });

  it('neutralizes javascript: and data:text/html links', () => {
    const dirty =
      '<a href="javascript:alert(1)">Bad</a> <a href="  java\tscript:void(0)">Sneaky</a> <a href="https://example.com">Good</a>';
    const out = sanitizeEmailHtml(dirty);
    assert.ok(!out.toLowerCase().includes('javascript:'));
    assert.ok(out.includes('href="#blocked"'));
    assert.ok(out.includes('href="https://example.com"'));
    assert.ok(out.includes('rel="noopener noreferrer"'));
  });

  it('converts plain text newlines safely', () => {
    const out = sanitizeEmailHtml('Line 1\nLine 2 <script>');
    assert.ok(out.includes('Line 1<br/>Line 2'));
    assert.ok(!out.includes('<script>'));
  });

  it('extracts plain text cleanly', () => {
    assert.equal(stripHtmlToText('<p>Hello <b>World</b></p><p>Next</p>'), 'Hello World\nNext');
  });
});
