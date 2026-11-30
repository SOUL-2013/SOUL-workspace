import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  normalizeLoginIdentifier,
  normalizeUsernameInput,
} from './auth';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('OrbitLaunch#2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('OrbitLaunch#2026', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('normalizeLoginIdentifier strips leading @, whitespace, and normalizes case', () => {
  assert.deepEqual(normalizeLoginIdentifier('  @Soumadip '), {
    primary: 'soumadip',
    fallbackUsername: 'soumadip',
  });
  assert.deepEqual(normalizeLoginIdentifier('Admin@Soul.Example '), {
    primary: 'admin@soul.example',
    fallbackUsername: 'adminsoul.example',
  });
});

test('normalizeUsernameInput converts spaces to underscores and removes unsafe chars', () => {
  assert.equal(normalizeUsernameInput(' Soumadip Sen '), 'soumadip_sen');
  assert.equal(normalizeUsernameInput('admin@123!'), 'admin123');
});
