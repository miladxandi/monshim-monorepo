/**
 * تصمیم «آیا این ویرایش ادمین نیاز به تأیید جداگانه دارد؟»
 *
 * دو حالت پرخطر طبق رکورد QA (item 11) نباید یک‌کلیکی commit شوند:
 *   • حذف نقش (role-strip) — کم شدن هر نقش از مجموعهٔ نقش‌های قبلی
 *   • غیرفعال‌سازی حساب — رفتن از isActive=true به false
 *
 * تابع خالص است تا با `node --test` بدون DOM قابل تست باشد.
 */

export interface AdminEditGuardInput {
  currentRoles: string[];
  nextRoles: string[];
  currentIsActive: boolean;
  nextIsActive: boolean;
}

export interface AdminEditGuardDecision {
  /** نقش‌هایی که از کاربر گرفته می‌شوند */
  strippedRoles: string[];
  /** آیا حساب در این ذخیره غیرفعال می‌شود */
  deactivating: boolean;
  /** اگر true باشد، ذخیره مستقیم ممنوع و تأیید صریح لازم است */
  requiresConfirmation: boolean;
}

export function planAdminUserEditConfirmation(
  input: AdminEditGuardInput,
): AdminEditGuardDecision {
  const next = new Set(input.nextRoles);
  const strippedRoles = input.currentRoles.filter(role => !next.has(role));
  const deactivating = input.currentIsActive && !input.nextIsActive;
  return {
    strippedRoles,
    deactivating,
    requiresConfirmation: strippedRoles.length > 0 || deactivating,
  };
}
