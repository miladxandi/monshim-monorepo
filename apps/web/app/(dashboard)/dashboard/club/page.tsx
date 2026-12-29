'use client';

import { MessageSquare, Plus, Search, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { ClubCustomersList } from '@/components/dashboard/club/club-customers-list';
import { CustomerDrawer } from '@/components/dashboard/club/customer-drawer';
import { GroupsDrawer } from '@/components/dashboard/club/groups-drawer';
import { ManualBookingDrawer } from '@/components/dashboard/club/manual-booking-drawer';
import { SmsCampaignsDrawer } from '@/components/dashboard/club/sms-campaigns-drawer';
import DashboardShell from '@/components/dashboard/layout/dashboard-shell';
import AppCard from '@/components/shared/app-card';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import FadeIn from '@/components/shared/fade-in';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDebounce } from '@/hooks/use-debounce';
import {
  useClubCustomers,
  useClubGroups,
  useRemoveClubCustomer,
} from '@/services/features/club/hooks';
import type { ClubCustomer } from '@/services/features/club/types';

const PAGE_LIMIT = 10;
const ALL_GROUPS = 'all';

export default function ClubPage() {
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState<string>(ALL_GROUPS);
  const [page, setPage] = useState(1);

  const [customerDrawerOpen, setCustomerDrawerOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<ClubCustomer | null>(
    null,
  );
  const [groupsDrawerOpen, setGroupsDrawerOpen] = useState(false);
  const [smsDrawerOpen, setSmsDrawerOpen] = useState(false);
  const [bookingCustomer, setBookingCustomer] = useState<ClubCustomer | null>(
    null,
  );
  const [customerToDelete, setCustomerToDelete] = useState<ClubCustomer | null>(
    null,
  );

  const debouncedSearch = useDebounce(search, 500);

  /**
   * باکس کشویی دکمه‌ها: موقعیت نوار مستقیم روی style عنصر
   * نوشته می‌شود، نه با state. (state باعث می‌شد هر فریمِ اسکرول یک
   * re-render کامل صفحه بگیرد و کشیدن با انگشت روی موبایل لگ‌دار شود.)
   */
  const actionsRef = useRef<HTMLDivElement>(null);
  const actionsTrackRef = useRef<HTMLDivElement>(null);
  const actionsThumbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = actionsRef.current;
    const track = actionsTrackRef.current;
    const thumb = actionsThumbRef.current;
    if (!el || !track || !thumb) return;

    const paint = () => {
      const max = el.scrollWidth - el.clientWidth;
      const pos = Math.min(Math.max(Math.abs(el.scrollLeft), 0), max);
      const overflow = max > 4;
      track.style.visibility = overflow ? 'visible' : 'hidden';
      track.setAttribute(
        'aria-valuenow',
        String(max > 0 ? Math.round((pos / max) * 100) : 0),
      );
      const ratio = el.scrollWidth > 0 ? el.clientWidth / el.scrollWidth : 1;
      const width = Math.max(ratio, 0.2);
      thumb.style.width = `${width * 100}%`;
      thumb.style.marginInlineStart = `${
        (1 - width) * (max > 0 ? pos / max : 0) * 100
      }%`;
    };
    paint();
    el.addEventListener('scroll', paint, { passive: true });
    const observer = new ResizeObserver(paint);
    observer.observe(el);

    const drag = (downEvent: PointerEvent) => {
      if (el.scrollWidth - el.clientWidth <= 4) return;
      downEvent.preventDefault();
      const max = el.scrollWidth - el.clientWidth;
      const moveTo = (clientX: number) => {
        const rect = track.getBoundingClientRect();
        const ratio = rect.width > 0 ? (rect.right - clientX) / rect.width : 0;
        el.style.scrollBehavior = 'auto';
        el.scrollLeft = -Math.min(Math.max(ratio, 0), 1) * max;
        paint();
      };
      moveTo(downEvent.clientX);
      const onMove = (e: PointerEvent) => moveTo(e.clientX);
      const onUp = () => {
        track.removeEventListener('pointermove', onMove);
        track.removeEventListener('pointerup', onUp);
        track.removeEventListener('pointercancel', onUp);
        el.style.scrollBehavior = '';
      };
      track.addEventListener('pointermove', onMove);
      track.addEventListener('pointerup', onUp);
      track.addEventListener('pointercancel', onUp);
    };
    track.addEventListener('pointerdown', drag);

    /**
     * درگ با ماوس/قلم روی خود باکس. لمس انگشت عمداً اینجا گرفته نمی‌شود؛
     * با touch-pan-x به‌صورت بومی و روان اسکرول می‌شود و مداخلهٔ JS
     * همان لگ قبلی را برمی‌گرداند.
     */
    const boxDragStart = (downEvent: PointerEvent) => {
      if (downEvent.pointerType === 'touch') return;
      if (el.scrollWidth - el.clientWidth <= 4) return;
      if ((downEvent.target as HTMLElement).closest('button')) return;
      const startX = downEvent.clientX;
      const startScroll = el.scrollLeft;
      let moved = false;
      const onMove = (e: PointerEvent) => {
        const dx = e.clientX - startX;
        if (!moved && Math.abs(dx) > 4) {
          moved = true;
          el.style.cursor = 'grabbing';
        }
        if (!moved) return;
        e.preventDefault();
        // در RTL scrollLeft منفی است؛ کشیدن به چپ = رفتن به انتهای لیست
        el.scrollLeft = startScroll + dx;
        paint();
      };
      const onUp = () => {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
        el.removeEventListener('pointercancel', onUp);
        el.style.cursor = '';
        if (moved) {
          // جلوگیری از کلیک اشتباه بعد از درگ
          const swallow = (clickEvent: MouseEvent) => {
            clickEvent.stopPropagation();
            clickEvent.preventDefault();
          };
          const opts = { capture: true };
          el.addEventListener('click', swallow, opts);
          setTimeout(() => el.removeEventListener('click', swallow, opts), 200);
        }
      };
      el.addEventListener('pointermove', onMove, { passive: false });
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
    };
    el.addEventListener('pointerdown', boxDragStart);

    return () => {
      el.removeEventListener('scroll', paint);
      el.removeEventListener('pointerdown', boxDragStart);
      track.removeEventListener('pointerdown', drag);
      observer.disconnect();
    };
  }, []);

  const { data: groups } = useClubGroups();
  const removeCustomer = useRemoveClubCustomer();

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      ...(groupId !== ALL_GROUPS ? { groupId } : {}),
      ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
    }),
    [page, groupId, debouncedSearch],
  );

  const { data, isLoading, isError } = useClubCustomers(queryParams);

  const openAddDrawer = () => {
    setEditingCustomer(null);
    setCustomerDrawerOpen(true);
  };

  const openEditDrawer = (customer: ClubCustomer) => {
    setEditingCustomer(customer);
    setCustomerDrawerOpen(true);
  };

  const handleDelete = async () => {
    if (!customerToDelete) return;
    // خطا در هوک نمایش داده می‌شود؛ ConfirmDialog روی خطا باز می‌ماند
    await removeCustomer.mutateAsync(customerToDelete.id);
  };

  const total = data?.pagination?.total ?? 0;

  return (
    <DashboardShell>
      <FadeIn>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
              <Users size={22} className="text-primary-600" />
              باشگاه مشتریان
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {total > 0
                ? `${total.toLocaleString('fa-IR')} مشتری ثبت شده`
                : 'لیست مشتریان و ثبت نوبت دستی'}
            </p>
          </div>

          <div className="w-full">
            <div
              ref={actionsRef}
              className="cursor-grab overflow-x-auto overflow-y-hidden rounded-xl border border-gray-100 bg-white p-2 overscroll-x-contain [scrollbar-width:none] touch-pan-x select-none [&::-webkit-scrollbar]:hidden"
            >
              <div className="flex w-max min-w-full gap-2">
                <Button
                  variant="outline"
                  className="shrink-0 gap-2"
                  onClick={() => setSmsDrawerOpen(true)}
                  data-testid="open-sms-campaigns"
                >
                  <MessageSquare size={16} />
                  ارسال پیامک گروهی
                </Button>
                <Button
                  variant="outline"
                  className="shrink-0"
                  onClick={() => setGroupsDrawerOpen(true)}
                >
                  مدیریت گروه‌ها
                </Button>
                <Button className="shrink-0 gap-2" onClick={openAddDrawer}>
                  <Plus size={16} />
                  افزودن مشتری
                </Button>
              </div>
            </div>
            <div
              ref={actionsTrackRef}
              className="mx-2 mt-1.5 h-1.5 cursor-pointer touch-none rounded-full bg-gray-100 invisible select-none"
              role="slider"
              aria-label="جابه‌جایی دکمه‌های عملیات"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={0}
            >
              <div
                ref={actionsThumbRef}
                className="h-full rounded-full bg-primary/60"
              />
            </div>
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.1}>
        <AppCard>
          {/* فیلترها */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <Input
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="جستجو در نام یا شماره موبایل..."
                className="pr-9 pl-9"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setPage(1);
                  }}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label="پاک کردن جستجو"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <Select
              value={groupId}
              onValueChange={value => {
                setGroupId(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full md:w-56">
                <SelectValue placeholder="همه گروه‌ها" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_GROUPS}>همه گروه‌ها</SelectItem>
                {groups?.map(group => (
                  <SelectItem key={group.id} value={group.id}>
                    {group.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </AppCard>
      </FadeIn>

      <FadeIn delay={0.15}>
        <ClubCustomersList
          customers={data?.data}
          isLoading={isLoading}
          isError={isError}
          pagination={data?.pagination}
          page={page}
          onPageChange={setPage}
          onEdit={openEditDrawer}
          onBook={setBookingCustomer}
          onDelete={setCustomerToDelete}
          filtered={!!debouncedSearch.trim() || groupId !== ALL_GROUPS}
        />
      </FadeIn>

      <CustomerDrawer
        open={customerDrawerOpen}
        onOpenChange={setCustomerDrawerOpen}
        customer={editingCustomer}
      />

      <GroupsDrawer
        open={groupsDrawerOpen}
        onOpenChange={setGroupsDrawerOpen}
      />

      <SmsCampaignsDrawer
        open={smsDrawerOpen}
        onOpenChange={setSmsDrawerOpen}
      />

      <ManualBookingDrawer
        open={!!bookingCustomer}
        onOpenChange={open => {
          if (!open) setBookingCustomer(null);
        }}
        customer={bookingCustomer}
      />

      <ConfirmDialog
        open={!!customerToDelete}
        onOpenChange={open => {
          if (!open) setCustomerToDelete(null);
        }}
        title="حذف مشتری"
        description={`آیا از حذف «${customerToDelete?.fullName ?? ''}» اطمینان دارید؟ این عمل قابل بازگشت نیست.`}
        confirmLabel="حذف مشتری"
        pendingLabel="در حال حذف..."
        onConfirm={handleDelete}
        isPending={removeCustomer.isPending}
      />
    </DashboardShell>
  );
}
