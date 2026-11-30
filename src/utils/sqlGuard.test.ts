import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeIdentifier, validateAndRewriteUserSql } from './sqlGuard';

test('sanitizes valid SQL identifiers and rejects invalid ones', () => {
  assert.equal(sanitizeIdentifier('Customer Orders'), 'customer_orders');
  assert.throws(() => sanitizeIdentifier('123bad'));
});

test('rewrites allowed logical table names to isolated physical tables', () => {
  const res = validateAndRewriteUserSql('SELECT id, name FROM customers WHERE id = 1;', {
    customers: 'udb_u1_db1_customers',
  });
  assert.equal(res.valid, true);
  assert.equal(res.operation, 'SELECT');
  assert.equal(res.rewrittenSql, 'SELECT id, name FROM "udb_u1_db1_customers" WHERE id = 1');
});

test('blocks system tables, DDL keywords, and multi-statement injection', () => {
  const map = { customers: 'udb_u1_db1_customers' };
  assert.equal(validateAndRewriteUserSql('SELECT * FROM users', map).valid, false);
  assert.equal(validateAndRewriteUserSql('DROP TABLE customers', map).valid, false);
  assert.equal(validateAndRewriteUserSql('SELECT * FROM customers; DELETE FROM customers', map).valid, false);
  assert.equal(validateAndRewriteUserSql('SELECT * FROM unknown_tbl', map).valid, false);
});
