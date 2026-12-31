// components/dashboard/services/services-modal.tsx
'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';

import FormProvider from '@/components/form/form-provider';
import RHFInput from '@/components/form/rhf-input';
import RHFNumberInput from '@/components/form/rhf-number-input';
import RHFSelect from '@/components/form/rhf-select';
import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import {
  MAX_SERVICE_DURATION_MINUTES,
  MAX_SERVICE_PRICE,
  MIN_SERVICE_PRICE,
} from '@/lib/pricing-band';
import { toPersianDigits, unformatNumberInput } from '@/lib/utils';
import { slotIntervalLabel } from '@/services/features/barber/hooks';
import {
  useCreateService,
  useUpdateService,
} from '@/services/features/services/hooks';

interface ServiceDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingService?: any;
}

const schema = z.object({
  name: z.string().min(1, 'نام خدمت الزامی است'),
  price: z.string().min(1, 'قیمت الزامی است'),
  depositPrice: z.string().optional(),
  duration: z.string().min(1, 'مدت زمان الزامی است'),
});

type FormData = z.infer<typeof schema>;

// همان الگوی صفحهٔ «ساعات کاری»: گزینه‌های آماده + «تعیین مدت زمان دیگر»
// که مقدار دلخواه (ساعت + دقیقه) اضافه شده و مثل بقیه گزینه می‌شود.
const CUSTOM_DURATIONS_KEY = 'monshim:custom-service-durations';
const CUSTOM_DURATION_VALUE = '__custom-duration';
const PRESET_DURATIONS = [15, 30, 45, 60, 90, 120, 150, 180];
// Duration cap and price band come from the shared contract
// (`packages/contracts/pricing/band.json`) — the same rule the API enforces.
const MAX_DURATION_MINUTES = MAX_SERVICE_DURATION_MINUTES;

function durationOption(value: number) {
  return { value: String(value), text: slotIntervalLabel(value) };
}

function parseFaNumber(raw: string): number {
  if (raw.trim() === '') return 0;
  const latin = raw.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  const num = Number(latin);
  return Number.isFinite(num) ? num : 0;
}

function readCustomDurations(): number[] {
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(CUSTOM_DURATIONS_KEY) ?? '[]',
    );
    return Array.isArray(parsed)
      ? parsed.filter(
          v =>
            Number.isInteger(v) &&
            v >= 1 &&
            v <= MAX_DURATION_MINUTES &&
            !PRESET_DURATIONS.includes(v),
        )
      : [];
  } catch {
    return [];
  }
}

export function ServiceDrawer({
  open,
  onOpenChange,
  editingService,
}: ServiceDrawerProps) {
  const createMutation = useCreateService();
  const updateMutation = useUpdateService();

  const methods = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      price: '',
      depositPrice: '',
      duration: '30',
    },
  });

  const { reset, handleSubmit } = methods;

  const [customDurations, setCustomDurations] = useState<number[]>([]);
  const [showCustomDuration, setShowCustomDuration] = useState(false);
  const [draftHours, setDraftHours] = useState('');
  const [draftMinutes, setDraftMinutes] = useState('');
  const lastDurationRef = useRef('30');

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- بازشدن درگاه، گزینه‌های دلخواه از حافظهٔ محلی خوانده می‌شود
      setCustomDurations(readCustomDurations());
       
      setShowCustomDuration(false);
    }
  }, [open]);

  useEffect(() => {
    if (editingService) {
      const duration = editingService.durationMinutes?.toString() ?? '30';
      reset({
        name: editingService.name,
        price: editingService.price?.toString() ?? '',
        depositPrice: editingService.depositPrice?.toString() ?? '',
        duration,
      });
      lastDurationRef.current = duration;
    } else {
      reset({
        name: '',
        price: '',
        depositPrice: '',
        duration: '30',
      });
      lastDurationRef.current = '30';
    }
  }, [editingService, reset, open]);

  const editingDuration = Number(editingService?.durationMinutes);
  const durationItems = [
    ...PRESET_DURATIONS.map(durationOption),
    ...[...customDurations].sort((a, b) => a - b).map(durationOption),
    ...(Number.isInteger(editingDuration) &&
    editingDuration >= 1 &&
    !PRESET_DURATIONS.includes(editingDuration) &&
    !customDurations.includes(editingDuration)
      ? [durationOption(editingDuration)]
      : []),
    { value: CUSTOM_DURATION_VALUE, text: 'تعیین مدت زمان دیگر' },
  ];

  const handleDurationSelect = (value: string) => {
    if (value === CUSTOM_DURATION_VALUE) {
      // مقدار فرم دست‌نخورده می‌ماند؛ فقط پنل ورودی مدت دلخواه باز می‌شود.
      methods.setValue('duration', lastDurationRef.current);
      setShowCustomDuration(true);
      return;
    }
    lastDurationRef.current = value;
    setShowCustomDuration(false);
  };

  const handleAddCustomDuration = () => {
    const minutes = parseFaNumber(draftHours) * 60 + parseFaNumber(draftMinutes);
    if (!Number.isInteger(minutes) || minutes < 1) {
      toast.error('مدت زمان را وارد کنید؛ حداقل ۱ دقیقه.');
      return;
    }
    if (minutes > MAX_DURATION_MINUTES) {
      toast.error('حداکثر مدت زمان ۲۴ ساعت است.');
      return;
    }

    const next = [...new Set([...customDurations, minutes])]
      .filter(v => !PRESET_DURATIONS.includes(v))
      .sort((a, b) => a - b);
    setCustomDurations(next);
    try {
      window.localStorage.setItem(CUSTOM_DURATIONS_KEY, JSON.stringify(next));
    } catch {
      // حافظهٔ محلی در حالت خصوصی در دسترس نیست؛ گزینه فقط برای همین نشست می‌ماند.
    }

    const value = String(minutes);
    lastDurationRef.current = value;
    methods.setValue('duration', value);
    setShowCustomDuration(false);
    setDraftHours('');
    setDraftMinutes('');
  };

  const onSubmit = (data: FormData) => {
    const price = unformatNumberInput(data.price);

    if (price < MIN_SERVICE_PRICE) {
      methods.setError('price', {
        type: 'manual',
        message: `قیمت باید حداقل ${toPersianDigits(MIN_SERVICE_PRICE)} تومان باشد.`,
      });

      return;
    }

    if (price > MAX_SERVICE_PRICE) {
      methods.setError('price', {
        type: 'manual',
        message: `قیمت نمی‌تواند بیشتر از ${toPersianDigits(MAX_SERVICE_PRICE)} تومان باشد.`,
      });

      return;
    }

    const depositPrice = data.depositPrice
      ? unformatNumberInput(data.depositPrice)
      : null;

    if (depositPrice !== null) {
      if (depositPrice < MIN_SERVICE_PRICE) {
        methods.setError('depositPrice', {
          type: 'manual',
          message: 'حداقل مبلغ بیعانه ۱۰۰ هزار تومان است.',
        });

        return;
      }

      if (depositPrice > price * 0.3) {
        methods.setError('depositPrice', {
          type: 'manual',
          message: 'بیعانه نمی‌تواند بیشتر از ۳۰٪ مبلغ کل باشد.',
        });

        return;
      }
    }

    const dto = {
      name: data.name,
      price,
      depositPrice,
      durationMinutes: parseInt(data.duration),
      isActive: true,
    };

    if (editingService) {
      updateMutation.mutate(
        { id: editingService.id, dto },
        {
          onSuccess: () => onOpenChange(false),
        },
      );
    } else {
      createMutation.mutate(dto, {
        onSuccess: () => onOpenChange(false),
      });
    }
  };

  const isLoading = createMutation.isPending || updateMutation.isPending;

  const handleClose = () => {
    reset();
    setShowCustomDuration(false);
    onOpenChange(false);
  };

  return (
    <Drawer open={open} onOpenChange={handleClose}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="text-center">
            {editingService ? 'ویرایش خدمت' : 'افزودن خدمت جدید'}
          </DrawerTitle>
          <DrawerDescription className="text-center text-sm">
            {editingService
              ? 'اطلاعات خدمت را ویرایش کنید'
              : 'خدمت جدیدی به لیست خود اضافه کنید'}
          </DrawerDescription>
        </DrawerHeader>

        <FormProvider
          methods={methods}
          onSubmit={handleSubmit(onSubmit)}
          className="px-4 pb-4 space-y-4"
        >
          <RHFInput
            name="name"
            label="نام خدمت"
            placeholder="مثلاً کوتاهی مو"
          />
          <RHFNumberInput
            name="price"
            label={`مبلغ کل (تومان) — بین ${toPersianDigits(MIN_SERVICE_PRICE)} تومان تا ${toPersianDigits(MAX_SERVICE_PRICE)} تومان`}
            outputType="string"
            placeholder="مثلاً ۱۵۰۰۰۰"
            allowDecimal={false}
          />
          <RHFNumberInput
            name="depositPrice"
            label="بیعانه — اختیاری (در صورت عدم تعیین بیعانه، کل مبلغ دریافت می‌شود)"
            outputType="string"
            placeholder="بین ۱۰۰ هزار تومان تا ۳۰٪ مبلغ کل"
            allowDecimal={false}
          />
          <RHFSelect
            name="duration"
            label="مدت زمان"
            items={durationItems}
            placeholder="انتخاب مدت زمان"
            onValueChange={handleDurationSelect}
          />
          {showCustomDuration && (
            <div className="space-y-3 rounded-xl border border-border p-3">
              <p className="text-xs font-medium text-muted-foreground">
                تعیین مدت زمان دیگر — حداکثر تا ۲۴ ساعت (ساعت + دقیقه)
              </p>
              <div className="flex items-center gap-2">
                <div className="flex flex-1 items-center gap-1.5">
                  <input
                    autoFocus
                    inputMode="numeric"
                    value={draftMinutes}
                    onChange={e => setDraftMinutes(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomDuration();
                      }
                    }}
                    placeholder="۳۰"
                    aria-label="دقیقه"
                    className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm"
                  />
                  <span className="shrink-0 text-xs text-muted-foreground">
                    دقیقه
                  </span>
                </div>
                <div className="flex flex-1 items-center gap-1.5">
                  <input
                    inputMode="numeric"
                    value={draftHours}
                    onChange={e => setDraftHours(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomDuration();
                      }
                    }}
                    placeholder="۱"
                    aria-label="ساعت"
                    className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm"
                  />
                  <span className="shrink-0 text-xs text-muted-foreground">
                    ساعت
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="flex-1"
                  onClick={handleAddCustomDuration}
                >
                  افزودن
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowCustomDuration(false)}
                >
                  انصراف
                </Button>
              </div>
            </div>
          )}
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading
              ? 'در حال ذخیره...'
              : editingService
                ? 'ویرایش'
                : 'افزودن'}
          </Button>
        </FormProvider>
      </DrawerContent>
    </Drawer>
  );
}
