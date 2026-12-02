import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSheet,
  shiftFormulaRefs,
  smartAutoFillValue,
  buildPivotSummary,
  colIndexToLetter,
  letterToColIndex,
} from './spreadsheetEngine';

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

test('evaluates logical, conditional aggregation, rounding, text, and date functions', () => {
  const res = evaluateSheet({
    A1: { raw: '150' },
    A2: { raw: 'Hello World' },
    A3: { raw: 'East' },
    A4: { raw: 'West' },
    A5: { raw: 'East' },
    B3: { raw: '100' },
    B4: { raw: '250' },
    B5: { raw: '300' },
    C1: { raw: '=IF(A1>100,"High","Low")' },
    C2: { raw: '=IFS(A1<50,"Small",A1>=150,"Large")' },
    C3: { raw: '=AND(A1>100, NOT(A1>500))' },
    C4: { raw: '=OR(A1<10, A1=150)' },
    C5: { raw: '=ROUND(3.14159, 2)' },
    C6: { raw: '=ROUNDUP(3.12, 1)' },
    C7: { raw: '=ROUNDDOWN(3.19, 1)' },
    C8: { raw: '=CONCAT(LEFT(A2, 5), " ", MID(A2, 7, 5))' },
    C9: { raw: '=LEN(A2)' },
    C10: { raw: '=SUMIF(A3:A5, "East", B3:B5)' },
    C11: { raw: '=COUNTIF(B3:B5, ">=250")' },
    C12: { raw: '=AVERAGEIF(A3:A5, "East", B3:B5)' },
    C13: { raw: '=DATE(2026, 3, 15)' },
    C14: { raw: '=YEAR(C13)' },
    C15: { raw: '=MONTH(C13)' },
    C16: { raw: '=DAY(C13)' },
    C17: { raw: '=IFERROR(10/0, 999)' },
  });
  assert.equal(res.C1.value, 'High');
  assert.equal(res.C2.value, 'Large');
  assert.equal(res.C3.value, true);
  assert.equal(res.C4.value, true);
  assert.equal(res.C5.value, 3.14);
  assert.equal(res.C6.value, 3.2);
  assert.equal(res.C7.value, 3.1);
  assert.equal(res.C8.value, 'Hello World');
  assert.equal(res.C9.value, 11);
  assert.equal(res.C10.value, 400);
  assert.equal(res.C11.value, 2);
  assert.equal(res.C12.value, 200);
  assert.equal(res.C13.value, '2026-03-15');
  assert.equal(res.C14.value, 2026);
  assert.equal(res.C15.value, 3);
  assert.equal(res.C16.value, 15);
  assert.equal(res.C17.value, 999);
});

test('evaluates VLOOKUP, HLOOKUP, XLOOKUP, INDEX, and MATCH', () => {
  const res = evaluateSheet({
    A1: { raw: 'SKU' },
    B1: { raw: 'Product' },
    C1: { raw: 'Price' },
    A2: { raw: '101' },
    B2: { raw: 'Orbit Pro' },
    C2: { raw: '499' },
    A3: { raw: '102' },
    B3: { raw: 'Orbit Lite' },
    C3: { raw: '199' },
    E1: { raw: '=VLOOKUP(102, A2:C3, 2, FALSE)' },
    E2: { raw: '=HLOOKUP("Price", A1:C3, 2, FALSE)' },
    E3: { raw: '=XLOOKUP("Orbit Pro", B2:B3, C2:C3, 0)' },
    E4: { raw: '=INDEX(A2:C3, 2, 3)' },
    E5: { raw: '=MATCH("Orbit Lite", B2:B3, 0)' },
    E6: { raw: '=XLOOKUP("Missing", B2:B3, C2:C3, "Fallback")' },
    E7: { raw: '=MATCH("Missing", B2:B3, 0)' },
  });
  assert.equal(res.E1.value, 'Orbit Lite');
  assert.equal(res.E2.value, 499);
  assert.equal(res.E3.value, 499);
  assert.equal(res.E4.value, 199);
  assert.equal(res.E5.value, 2);
  assert.equal(res.E6.value, 'Fallback');
  assert.equal(res.E7.error, '#N/A');
});

test('supports cross-sheet references and named ranges', () => {
  const sheet1Cells = {
    A1: { raw: '=SUM(SALES) + Sheet2!A1' },
    A2: { raw: "=SUM('Q2 Data'!B1:B2) * TAX" },
  };
  const sheet2Cells = {
    A1: { raw: '50' },
  };
  const q2Cells = {
    B1: { raw: '100' },
    B2: { raw: '200' },
    C1: { raw: '0.1' },
  };
  const res = evaluateSheet(sheet1Cells, {
    activeSheetName: 'Sheet1',
    allSheets: [
      { id: '1', name: 'Sheet1', cells: sheet1Cells },
      { id: '2', name: 'Sheet2', cells: sheet2Cells },
      { id: '3', name: 'Q2 Data', cells: q2Cells },
    ],
    namedRanges: {
      SALES: 'Sheet2!A1:A1',
      TAX: "'Q2 Data'!C1",
    },
  });
  assert.equal(res.A1.value, 100);
  assert.equal(res.A2.value, 30);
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

test('auto-fill and pivot helpers work accurately', () => {
  assert.equal(shiftFormulaRefs('=SUM(A1:$B$2)', 1, 2), '=SUM(B3:$B$2)');
  assert.equal(smartAutoFillValue('10', 3, 0, 3), '13');
  assert.equal(smartAutoFillValue('2026-01-01', 2, 0, 2), '2026-01-03');
  const pivot = buildPivotSummary(
    {
      A2: { display: 'North', value: 'North' },
      B2: { display: '100', value: 100 },
      A3: { display: 'North', value: 'North' },
      B3: { display: '200', value: 200 },
      A4: { display: 'South', value: 'South' },
      B4: { display: '50', value: 50 },
    },
    'A',
    'B',
    'sum'
  );
  assert.deepEqual(pivot, [
    { group: 'North', value: 300, count: 2 },
    { group: 'South', value: 50, count: 1 },
  ]);
});
