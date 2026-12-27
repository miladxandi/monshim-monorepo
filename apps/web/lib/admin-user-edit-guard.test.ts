import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planAdminUserEditConfirmation } from './admin-user-edit-guard';

/**
 * سیاست تأییدِ جداگانه برای ویرایش ادمینِ کاربر (یافتهٔ item 11 در گیت QA):
 * حذف نقش و غیرفعال‌سازی حساب نباید یک‌کلیکی commit شوند.
 */

test('تغییرات بی‌خطر (نام/تلفن/تاریخ تولد) تأیید نمی‌خواهند', () => {
  const decision = planAdminUserEditConfirmation({
    currentRoles: ['user'],
    nextRoles: ['user'],
    currentIsActive: true,
    nextIsActive: true,
  });
  assert.equal(decision.requiresConfirmation, false);
  assert.deepEqual(decision.strippedRoles, []);
  assert.equal(decision.deactivating, false);
});

test('افزودن نقش (نه حذف) لازم به تأیید نمی‌کند', () => {
  const decision = planAdminUserEditConfirmation({
    currentRoles: ['user'],
    nextRoles: ['user', 'barber'],
    currentIsActive: true,
    nextIsActive: true,
  });
  assert.equal(decision.requiresConfirmation, false);
});

test('حذف نقش — حتی کنار افزودن نقش دیگر — تأیید می‌خواهد', () => {
  const decision = planAdminUserEditConfirmation({
    currentRoles: ['user', 'admin'],
    nextRoles: ['user', 'barber'],
    currentIsActive: true,
    nextIsActive: true,
  });
  assert.equal(decision.requiresConfirmation, true);
  assert.deepEqual(decision.strippedRoles, ['admin']);
});

test('غیرفعال‌سازی حساب تأیید می‌خواهد و فعال‌سازی مجدد نه', () => {
  const deactivate = planAdminUserEditConfirmation({
    currentRoles: ['user'],
    nextRoles: ['user'],
    currentIsActive: true,
    nextIsActive: false,
  });
  assert.equal(deactivate.requiresConfirmation, true);
  assert.equal(deactivate.deactivating, true);

  const reactivate = planAdminUserEditConfirmation({
    currentRoles: ['user'],
    nextRoles: ['user'],
    currentIsActive: false,
    nextIsActive: true,
  });
  assert.equal(reactivate.requiresConfirmation, false);
  assert.equal(reactivate.deactivating, false);
});

test('حذف نقش و غیرفعال‌سازی هم‌زمان، هر دو در تصمیم ثبت می‌شوند', () => {
  const decision = planAdminUserEditConfirmation({
    currentRoles: ['user', 'barber'],
    nextRoles: ['user'],
    currentIsActive: true,
    nextIsActive: false,
  });
  assert.equal(decision.requiresConfirmation, true);
  assert.deepEqual(decision.strippedRoles, ['barber']);
  assert.equal(decision.deactivating, true);
});
