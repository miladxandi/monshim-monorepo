export function locationPath(province: string, city?: string) {
  return `/providers/${encodeURIComponent(province)}${city ? `/${encodeURIComponent(city)}` : ''}`;
}

/**
 * ⚠️ در Next 16 پارامتر مسیرِ داینامیک **decode نشده** به دست صفحه می‌رسد
 * (مثلاً `%D8%A7%D9%84%D8%A8%D8%B1%D8%B2` به‌جای `البرز`). مقایسهٔ مستقیم با
 * slug دیتابیس هیچ‌وقت برقرار نمی‌شود و صفحه‌های منطقه‌ای همیشه ۴۰۴
 * می‌دادند. پس پیش از مقایسه باید decode شود.
 */
export function decodeLocationSlug(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    // % نامعتبر در URL — همان رشتهٔ خام را نگه می‌داریم.
    return raw;
  }
}
