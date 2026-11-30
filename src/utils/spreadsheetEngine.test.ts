import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateSheet, shiftFormulaRefs, colIndexToLetter, letterToColIndex } from './spreadsheetEngine';

test('column coordinate helpers convert accurately', () => {
  assert.equal(colIndexToLetter(0), 'A');
  assert.equal(colIndexToLetter(25), 'Z');
  assert.equal(colIndexToLetter(26), 'AA');
  assert.equal(letterToColIndex('AA'), 26);
});

test('evaluates arithmetic, SUM, AVERAGE, COUNT, COUNTA, MAX, MIN', () => {
  const res = evaluateSheet({
    A1: { raw: '10' },
    A2: { raw: '20' },
    A3: { raw: '30' },
    A4: { raw: 'Label' },
    B1: { raw: '=SUM(A1:A3)' },
    B2: { raw: '=AVERAGE(A1:A3)' },
    B3: { raw: '=COUNT(A1:A4)' },
    B4: { raw: '=COUNTA(A1:A4)' },
    B5: { raw: '=MAX(A1:A3)' },
    B6: { raw: '=MIN(A1:A3)' },
  });
  assert.equal(res.B1.value, 60);
  assert.equal(res.B2.value, 20);
  assert.equal(res.B3.value, 3);
  assert.equal(res.B4.value, 4);
  assert.equal(res.B5.value, 30);
  assert.equal(res.B6.value, 10);
});

test('evaluates logical, rounding, and text functions', () => {
  const res = evaluateSheet({
    A1: { raw: '150' },
    A2: { raw: 'Hello World' },
    B1: { raw: '=IF(A1>100,"High","Low")' },
    B2: { raw: '=AND(A1>100, A1<200)' },
    B3: { raw: '=OR(A1<10, A1=150)' },
    B4: { raw: '=ROUND(3.14159, 2)' },
    B5: { raw: '=CONCAT(LEFT(A2, 5), " ", RIGHT(A2, 5))' },
    B6: { raw: '=LEN(A2)' },
    B7: { raw: '=TODAY()' },
    B8: { raw: '=NOW()' },
  });
  assert.equal(res.B1.value, 'High');
  assert.equal(res.B2.value, true);
  assert.equal(res.B3.value, true);
  assert.equal(res.B4.value, 3.14);
  assert.equal(res.B5.value, 'Hello World');
  assert.equal(res.B6.value, 11);
  assert.match(String(res.B7.value), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(String(res.B8.value), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
});

test('detects circular references and division by zero', () => {
  const res = evaluateSheet({
    A1: { raw: '=B1+1' },
    B1: { raw: '=A1+1' },
    C1: { raw: '=10/0' },
  });
  assert.equal(res.A1.error, '#CYCLE!');
  assert.equal(res.C1.error, '#DIV/0!');
});

test('auto-fill shifts relative references while preserving absolute $ refs', () => {
  assert.equal(shiftFormulaRefs('=SUM(A1:$B$2)', 1, 2), '=SUM(B3:$B$2)');
});
