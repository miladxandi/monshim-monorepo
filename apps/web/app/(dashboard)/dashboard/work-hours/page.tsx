// app/(dashboard)/dashboard/work-hours/page.tsx
'use client';

import { Check, Clock, Loader2, Plus, Timer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import DashboardShell from '@/components/dashboard/layout/dashboard-shell';
import { WorkHoursDrawer } from '@/components/dashboard/work-hours/work-hours-drawer';
import AppCard from '@/components/shared/app-card';
import FadeIn from '@/components/shared/fade-in';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toFa } from '@/lib/jalali';
import { cn } from '@/lib/utils';
import {
  slotIntervalLabel,
  useMyBarberProfile,
  useUpdateSlotInterval,
  useWorkHours,
} from '@/services/features/barber/hooks';

const DAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
];

const CUSTOM_INTERVALS_KEY = 'monshim:custom-slot-intervals';

const SLOT_INTERVAL_PRESETS = [30, 45, 60];

// سقف فاصله زمانی: ۲۴ ساعت — همان قیدی که API هم اعمال می‌کند.
const MAX_INTERVAL_MINUTES = 24 * 60;

interface IntervalOption {
  value: number;
  label: string;
  sample: string;
}

function faTime(totalMinutes: number): string {
  const m = ((totalMinutes % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return toFa(`${hh}:${mm}`);
}

function intervalOption(value: number): IntervalOption {
  return {
    value,
    label: slotIntervalLabel(value),
    sample: [0, 1, 2].map(k => faTime(540 + k * value)).join('، '),
  };
}

function readCustomIntervals(): number[] {
  try {
    const raw = localStorage.getItem(CUSTOM_INTERVALS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (v): v is number =>
          typeof v === 'number' &&
          Number.isInteger(v) &&
          v >= 1 &&
          v <= MAX_INTERVAL_MINUTES,
      )
      .filter(v => !SLOT_INTERVAL_PRESETS.includes(v));
  } catch {
    return [];
  }
}

function normalizeInterval(value?: number | null): number {
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_INTERVAL_MINUTES
  ) {
    return value;
  }
  return 30;
}

export default function WorkHoursPage() {
  const { data: workHours, isLoading: workHoursLoading } = useWorkHours();
  const { data: profileData, isLoading: profileLoading } = useMyBarberProfile();
  const updateIntervalMutation = useUpdateSlotInterval();

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [customIntervals, setCustomIntervals] = useState<number[]>([]);
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [draftHours, setDraftHours] = useState('');
  const [draftMinutes, setDraftMinutes] = useState('');

  const persistCustomIntervals = (next: number[]) => {
    setCustomIntervals(next);
    try {
      localStorage.setItem(CUSTOM_INTERVALS_KEY, JSON.stringify(next));
    } catch {
      // حافظه محلی در دسترس نیست؛ مقدار بازه در همان نشست انتخاب می‌شود.
    }
  };

  // خواندن localStorage باید بعد از hydration انجام شود؛ در رندر اولیه
  // (SSR) خالی می‌ماند تا HTML سرور و کلاینت یکسان بمانند.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCustomIntervals(readCustomIntervals());
  }, []);

  const isLoading = workHoursLoading || profileLoading;
  const currentInterval = normalizeInterval(
    profileData?.data?.slotIntervalMinutes,
  );

  // مقدار فعلیِ سفارشی (مثلاً ثبت‌شده در دستگاه دیگری) همیشه در فهرست می‌ماند.
  const allCustom = [...new Set([...customIntervals, currentInterval])]
    .filter(v => !SLOT_INTERVAL_PRESETS.includes(v))
    .sort((a, b) => a - b);
  const options: IntervalOption[] = [
    ...[...SLOT_INTERVAL_PRESETS, ...allCustom].map(intervalOption),
  ];
  const currentOption =
    options.find(opt => opt.value === currentInterval) ?? options[0];

  const handleSelectInterval = (nextInterval: number) => {
    if (nextInterval === currentInterval || updateIntervalMutation.isPending) {
      return;
    }
    updateIntervalMutation.mutate(nextInterval);
  };

  const handleAddCustom = () => {
    const toNumber = (raw: string) =>
      raw.trim() === ''
        ? 0
        : Number(raw.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))));
    // بازه باید عدد صحیح بین ۱ دقیقه تا ۲۴ ساعت باشد
    // (مثلاً ۹۰ دقیقه در فیلد دقیقه هم معتبر است و به ساعت تبدیل می‌شود).
    const parsed = toNumber(draftHours) * 60 + toNumber(draftMinutes);
    if (!Number.isInteger(parsed) || parsed < 1) {
      toast.error('فاصله زمانی را وارد کنید؛ حداقل ۱ دقیقه.');
      return;
    }
    if (parsed > MAX_INTERVAL_MINUTES) {
      toast.error('حداکثر فاصله زمانی ۲۴ ساعت است.');
      return;
    }
    const next = [...new Set([...customIntervals, parsed])].sort(
      (a, b) => a - b,
    );
    persistCustomIntervals(next);
    setIsAddingCustom(false);
    setDraftHours('');
    setDraftMinutes('');
    handleSelectInterval(parsed);
  };

  // حذف فقط برای گزینه‌های دلخواه (غیر از بازه‌های آماده) نمایش داده می‌شود.
  // اگر گزینه حذف‌شده همان بازه فعال باشد، فهرست روی اولین گزینه بازمی‌گردد.
  const handleRemoveCustom = (value: number) => {
    persistCustomIntervals(customIntervals.filter(v => v !== value));
    if (currentInterval === value) {
      handleSelectInterval(SLOT_INTERVAL_PRESETS[0]);
    }
  };

  if (isLoading) {
    return (
      <DashboardShell>
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-4 h-44 w-full rounded-2xl" />
        <div className="mt-4 space-y-4">
          {DAYS.map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <FadeIn>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-800">
              ساعات و بازه‌های رزرو
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              ساعات پذیرش روزانه و فاصله زمانی بین ساعت‌های قابل رزرو را تنظیم
              کنید.
            </p>
          </div>
          <Button onClick={() => setIsDrawerOpen(true)} className="gap-2">
            <Plus size={16} /> ویرایش ساعات رزرو
          </Button>
        </div>
      </FadeIn>

      {/* تنظیم فاصله زمانی اسلات‌های قابل رزرو */}
      <FadeIn delay={0.05}>
        <AppCard className="mt-4 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-2 text-primary">
                <Timer size={18} />
              </div>
              <div>
                <h3 className="text-sm font-black text-gray-900 sm:text-base">
                  فاصله زمانی نوبت‌های قابل رزرو
                </h3>
                <p className="mt-1 text-xs leading-6 text-gray-500">
                  مشخص کنید هنگام رزرو نوبت توسط مشتری، ساعت‌های خالی با چه
                  فاصله‌ای نمایش داده شوند.
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary-2 px-3 py-1 text-xs font-bold text-primary">
              <Clock size={13} />
              فعال: {currentOption.label}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="انتخاب فاصله زمانی نوبت‌ها"
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            {options.map(option => {
              const selected = currentInterval === option.value;
              const isSavingThis =
                updateIntervalMutation.isPending &&
                updateIntervalMutation.variables === option.value;
              const isCustom = !SLOT_INTERVAL_PRESETS.includes(option.value);

              return (
                <div key={option.value} className="relative">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={updateIntervalMutation.isPending}
                    onClick={() => handleSelectInterval(option.value)}
                    className={cn(
                      'flex w-full flex-col items-start gap-1.5 rounded-2xl border-2 p-3.5 text-right transition-all disabled:opacity-65',
                      selected
                        ? 'border-primary bg-primary-3 shadow-xs'
                        : 'border-gray-100 bg-gray-50/70 hover:border-primary/35 hover:bg-white',
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={cn(
                          'text-sm font-black sm:text-base',
                          selected ? 'text-primary' : 'text-gray-800',
                        )}
                      >
                        {option.label}
                      </span>

                      <span
                        className={cn(
                          'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                          selected
                            ? 'border-primary bg-primary text-white'
                            : 'border-gray-300 bg-white text-transparent',
                        )}
                      >
                        {isSavingThis ? (
                          <Loader2
                            size={12}
                            className="animate-spin text-primary"
                          />
                        ) : (
                          <Check size={12} strokeWidth={3} />
                        )}
                      </span>
                    </div>

                    <span className="text-[11px] text-gray-500">
                      نمونه: {option.sample}
                    </span>
                  </button>

                  {isCustom && (
                    <button
                      type="button"
                      aria-label={`حذف بازه ${option.label}`}
                      disabled={updateIntervalMutation.isPending}
                      onClick={() => handleRemoveCustom(option.value)}
                      className="absolute -top-1.5 -left-1.5 z-10 flex size-5 items-center justify-center rounded-full border border-white bg-red-500 text-white shadow-sm transition-colors hover:bg-red-600 disabled:opacity-60"
                    >
                      <X size={11} strokeWidth={3} />
                    </button>
                  )}
                </div>
              );
            })}

            {/* همیشه آخرین گزینه: افزودن فاصله دلخواه */}
            <button
              type="button"
              disabled={updateIntervalMutation.isPending}
              onClick={() => {
                setIsAddingCustom(v => !v);
                setDraftHours('');
                setDraftMinutes('');
              }}
              aria-expanded={isAddingCustom}
              className={cn(
                'relative flex flex-col items-start gap-1.5 rounded-2xl border-2 border-dashed p-3.5 text-right transition-all disabled:opacity-65',
                isAddingCustom
                  ? 'border-primary bg-primary-3 shadow-xs'
                  : 'border-gray-200 bg-white/60 hover:border-primary/35 hover:bg-white',
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-black text-gray-800 sm:text-base">
                  <Plus size={16} className="text-primary" />
                  تعیین فاصله زمانی دیگر
                </span>
              </div>
              <span className="text-[11px] text-gray-500">
                حداکثر تا ۲۴ ساعت (ساعت + دقیقه)
              </span>
            </button>
          </div>

          {isAddingCustom && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  autoFocus
                  value={draftMinutes}
                  onChange={e => setDraftMinutes(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustom();
                    }
                  }}
                  placeholder="۳۰"
                  aria-label="دقیقه فاصله زمانی دلخواه"
                  className="h-10 w-16 rounded-xl border border-gray-200 bg-white px-3 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                />
                <span className="text-xs text-gray-500">دقیقه</span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={draftHours}
                  onChange={e => setDraftHours(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustom();
                    }
                  }}
                  placeholder="۱"
                  aria-label="ساعت فاصله زمانی دلخواه"
                  className="h-10 w-16 rounded-xl border border-gray-200 bg-white px-3 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                />
                <span className="text-xs text-gray-500">ساعت</span>
              </div>
              <Button size="sm" onClick={handleAddCustom} className="gap-1.5">
                <Plus size={14} />
                افزودن
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setIsAddingCustom(false);
                  setDraftHours('');
                  setDraftMinutes('');
                }}
              >
                انصراف
              </Button>
            </div>
          )}
        </AppCard>
      </FadeIn>

      <FadeIn delay={0.1}>
        <div className="mt-4 space-y-4">
          {DAYS.map((day, idx) => {
            const daySlots =
              workHours?.data?.filter(h => h.dayOfWeek === idx) ?? [];
            return (
              <AppCard key={idx}>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-gray-800">{day}</h3>
                  <span className="text-xs text-gray-400">
                    {toFa(daySlots.length)} بازه
                  </span>
                </div>
                <div className="mt-3 space-y-2">
                  {daySlots.map((slot, slotIndex) => (
                    <div
                      key={slotIndex}
                      className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 p-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          dir="ltr"
                          className="text-sm font-medium text-gray-600 tabular-nums"
                        >
                          {toFa(slot.startTime.slice(0, 5))}
                        </span>
                        <span className="text-gray-400">تا</span>
                        <span
                          dir="ltr"
                          className="text-sm font-medium text-gray-600 tabular-nums"
                        >
                          {toFa(slot.endTime.slice(0, 5))}
                        </span>
                      </div>
                    </div>
                  ))}
                  {daySlots.length === 0 && (
                    <p className="py-3 text-center text-sm text-gray-400">
                      بازه‌ای تعریف نشده
                    </p>
                  )}
                </div>
              </AppCard>
            );
          })}
        </div>
      </FadeIn>

      <WorkHoursDrawer open={isDrawerOpen} onOpenChange={setIsDrawerOpen} />
    </DashboardShell>
  );
}
