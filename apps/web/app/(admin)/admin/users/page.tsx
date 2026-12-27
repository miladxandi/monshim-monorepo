'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MoreHorizontalIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { BirthDatePicker } from '@/components/form/birth-date-picker';
import FormProvider from '@/components/form/form-provider';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import CustomPagination from '@/components/shared/custom-pagination';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebounce } from '@/hooks/use-debounce';
import { planAdminUserEditConfirmation } from '@/lib/admin-user-edit-guard';
import { isoToJalali, jalaliToIso } from '@/lib/date-utils';
import { toFa } from '@/lib/jalali';
import {
  useDeleteUser,
  useEditUserAsAdmin,
  useUsersList,
} from '@/services/features/users/hooks';
import { UserResponse } from '@/services/features/users/types';

const IRAN_PHONE_REGEX = /^09\d{9}$/;

const ROLE_LABELS: Record<string, string> = {
  user: 'کاربر',
  admin: 'مدیر',
  barber: 'آرایشگر',
};

const editSchema = z.object({
  fullName: z
    .string()
    .min(1, 'نام و نام خانوادگی الزامی است')
    .max(120, 'حداکثر ۱۲۰ نویسه'),
  phone: z
    .string()
    .length(11, 'شماره موبایل معتبر نیست')
    .regex(IRAN_PHONE_REGEX, 'شماره موبایل معتبر نیست'),
  birthDate: z.string().optional(),
  roles: z
    .array(z.string())
    .min(1, 'حداقل یک نقش را انتخاب کنید'),
  isActive: z.boolean(),
});

type EditFormValues = z.infer<typeof editSchema>;

function EditUserDialog({
  user,
  onOpenChange,
}: {
  user: UserResponse | null;
  onOpenChange: (open: boolean) => void;
}) {
  const editUser = useEditUserAsAdmin();
  const methods = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      fullName: '',
      phone: '',
      birthDate: '',
      roles: ['user'],
      isActive: true,
    },
  });
  const { register, reset, control, setValue, handleSubmit, formState } =
    methods;
  const errors = formState.errors;

  const roles = useWatch({ control, name: 'roles' }) ?? [];
  const isActive = Boolean(useWatch({ control, name: 'isActive' }));

  useEffect(() => {
    if (!user) return;
    reset({
      fullName: user.fullName,
      phone: user.phone,
      birthDate: isoToJalali(user.birthDate) || '',
      roles: [...user.roles],
      isActive: user.isActive,
    });
  }, [user, reset]);

  const toggleRole = (role: string) => {
    const current = roles ?? [];
    const next = current.includes(role)
      ? current.filter(r => r !== role)
      : [...current, role];
    setValue('roles', next, { shouldValidate: true });
  };

  /**
   * حذف نقش یا غیرفعال‌سازی حساب یک‌کلیکی نباشد: همین دو حالت اول از مدیر
   * تأیید صریح گرفته می‌شود و بقیهٔ ویرایش‌ها مستقیم ذخیره می‌گردند.
   */
  const [pendingRiskyEdit, setPendingRiskyEdit] = useState<{
    values: EditFormValues;
    strippedRoles: string[];
    deactivating: boolean;
  } | null>(null);

  const applyEdit = async (values: EditFormValues) => {
    if (!user) return;
    await editUser.mutateAsync({
      id: user.id,
      dto: {
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        birthDate: jalaliToIso(values.birthDate ?? '') ?? null,
        roles: values.roles,
        isActive: values.isActive,
      },
    });
    onOpenChange(false);
  };

  const onSubmit = handleSubmit(async values => {
    if (!user) return;
    const decision = planAdminUserEditConfirmation({
      currentRoles: user.roles,
      nextRoles: values.roles,
      currentIsActive: user.isActive,
      nextIsActive: values.isActive,
    });
    if (decision.requiresConfirmation) {
      setPendingRiskyEdit({
        values,
        strippedRoles: decision.strippedRoles,
        deactivating: decision.deactivating,
      });
      return;
    }
    try {
      await applyEdit(values);
    } catch {
      /* toast نمایش داده شده؛ dialog باز می‌ماند */
    }
  });

  return (
    <>
      <Dialog
        open={Boolean(user)}
        onOpenChange={open => {
          if (!open) onOpenChange(false);
        }}
      >
      <DialogContent className="max-w-md rounded-3xl">
        <DialogHeader>
          <DialogTitle>ویرایش کاربر</DialogTitle>
          <DialogDescription>
            با تغییر شماره موبایل، ورود و پیامک‌های بعدی کاربر با شمارهٔ جدید
            انجام می‌شود و رکوردهای باشگاه مشتریان او هم به‌روز می‌گردند.
          </DialogDescription>
        </DialogHeader>

        <FormProvider
          methods={methods}
          onSubmit={onSubmit}
          className="space-y-4"
        >
          <div className="space-y-1">
            <label className="text-sm font-medium">نام و نام خانوادگی</label>
            <Input dir="rtl" {...register('fullName')} />
            <FieldError errors={[errors.fullName]} />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">شماره موبایل</label>
            <Input
              dir="ltr"
              inputMode="numeric"
              maxLength={11}
              placeholder="09123456789"
              {...register('phone')}
              className="text-center"
            />
            <FieldError errors={[errors.phone]} />
          </div>

          <BirthDatePicker name="birthDate" label="تاریخ تولد" />

          <div className="space-y-1">
            <label className="text-sm font-medium">نقش‌ها</label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(ROLE_LABELS).map(([role, label]) => {
                const selected = roles.includes(role);
                return (
                  <Button
                    key={role}
                    type="button"
                    variant={selected ? 'default' : 'outline'}
                    size="sm"
                    className="rounded-full"
                    onClick={() => toggleRole(role)}
                  >
                    {label}
                  </Button>
                );
              })}
            </div>
            <FieldError errors={[errors.roles]} />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 px-3 py-2">
            <label className="text-sm font-medium" htmlFor="user-active">
              حساب فعال (غیرفعال‌سازی = مسدودسازی ورود کاربر)
            </label>
            <Switch
              id="user-active"
              checked={isActive}
              onCheckedChange={next =>
                setValue('isActive', next, { shouldValidate: true })
              }
            />
          </div>

          <DialogFooter className="gap-2 sm:justify-start">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={editUser.isPending}
              onClick={() => onOpenChange(false)}
            >
              انصراف
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={editUser.isPending}
            >
              {editUser.isPending ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
            </Button>
          </DialogFooter>
        </FormProvider>
      </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={Boolean(pendingRiskyEdit)}
        onOpenChange={open => {
          if (!open) setPendingRiskyEdit(null);
        }}
        title={
          pendingRiskyEdit?.deactivating
            ? 'غیرفعال‌سازی حساب کاربر'
            : 'حذف نقش‌های کاربر'
        }
        description={
          pendingRiskyEdit && user ? (
            <>
              {pendingRiskyEdit.strippedRoles.length > 0 ? (
                <p className="mb-2">
                  نقش/نقش‌های{' '}
                  <b dir="rtl">
                    {pendingRiskyEdit.strippedRoles
                      .map(r => ROLE_LABELS[r] ?? r)
                      .join('، ')}
                  </b>{' '}
                  از «{user.fullName}» برداشته می‌شود.
                </p>
              ) : null}
              {pendingRiskyEdit.deactivating ? (
                <p className="mb-2">
                  حساب «{user.fullName}» غیرفعال می‌شود؛ ورود کاربر مسدود و
                  حساب او عملاً BLOCK می‌گردد.
                </p>
              ) : null}
              <p>آیا از ذخیره این تغییرات مطمئن هستید؟</p>
            </>
          ) : null
        }
        confirmLabel="تأیید و ذخیره تغییرات"
        pendingLabel="در حال ذخیره..."
        onConfirm={async () => {
          if (!pendingRiskyEdit) return;
          await applyEdit(pendingRiskyEdit.values);
          setPendingRiskyEdit(null);
        }}
        isPending={editUser.isPending}
      />
    </>
  );
}

export default function Users() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [userToDelete, setUserToDelete] = useState<UserResponse | null>(null);
  const [userToEdit, setUserToEdit] = useState<UserResponse | null>(null);
  const deleteUser = useDeleteUser();

  const debouncedSearch = useDebounce(search, 500);

  const { data } = useUsersList({
    page,
    search: debouncedSearch,
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <Input
          placeholder="جستجو"
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="w-full bg-white sm:w-96"
        />
      </div>
      <div className="bg-white rounded-sm overflow-hidden">
        <Table dir="rtl">
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">آیدی</TableHead>
              <TableHead>نام و نام خانوادگی</TableHead>
              <TableHead>شماره تلفن</TableHead>
              <TableHead>تاریخ تولد</TableHead>
              <TableHead>نقش</TableHead>
              <TableHead>عملیات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.data.map((user: UserResponse) => (
              <TableRow key={user.id}>
                <TableCell className="text-center">{user.id}</TableCell>
                <TableCell>{user.fullName}</TableCell>
                <TableCell>{user.phone}</TableCell>
                <TableCell>
                  {user.birthDate ? toFa(isoToJalali(user.birthDate)) || '—' : '—'}
                </TableCell>
                <TableCell>{user.roles.map(r => ROLE_LABELS[r] ?? r).join(' - ')}</TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="size-8">
                        <MoreHorizontalIcon />
                        <span className="sr-only">Open menu</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setUserToEdit(user)}>
                        ویرایش کاربر
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setUserToDelete(user)}
                      >
                        حذف
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={6}>
                <CustomPagination
                  totalPages={data?.pagination?.totalPages ?? 1}
                  currentPage={page}
                  onPageChange={setPage}
                />
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <ConfirmDialog
        open={Boolean(userToDelete)}
        onOpenChange={open => {
          if (!open) setUserToDelete(null);
        }}
        title="حذف کاربر"
        description={
          userToDelete ? (
            <>
              آیا از حذف کاربر «{userToDelete.fullName}» با شمارهٔ{' '}
              {userToDelete.phone} مطمئن هستید؟ این عملیات قابل بازگشت نیست.
            </>
          ) : null
        }
        confirmLabel="حذف کاربر"
        pendingLabel="در حال حذف..."
        onConfirm={async () => {
          if (!userToDelete) return;
          await deleteUser.mutateAsync(userToDelete.id);
          setUserToDelete(null);
        }}
        isPending={deleteUser.isPending}
      />
      <EditUserDialog
        user={userToEdit}
        onOpenChange={open => {
          if (!open) setUserToEdit(null);
        }}
      />
    </div>
  );
}
