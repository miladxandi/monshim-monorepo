import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ClubCustomer } from 'src/club/entities/club-customer.entity';
import { Role } from 'src/common/enum/role.enum';

import { UsersService } from './users.service';

type Row = Record<string, unknown>;

interface ClubRow {
  id: string;
  customerId: number;
  fullName: string;
  phone: string;
}

/**
 * ارزیابی سادهٔ شرط‌های `FindOptionsWhere` (آرایه = OR، کلیدها = AND)
 * با پشتیبانی از عملگرهای `Not` و `In` تایپ‌اورم — فقط برای فیکِ حافظه‌ای.
 */
function matchesCondition(row: object, condition: Row): boolean {
  const record = row as Row;
  return Object.entries(condition).every(([key, expected]) => {
    const actual = record[key];
    const operator = expected as {
      type?: string;
      value?: unknown;
      getValue?: () => unknown;
    };
    if (
      operator &&
      typeof operator === 'object' &&
      typeof operator.type === 'string'
    ) {
      const value =
        typeof operator.getValue === 'function'
          ? operator.getValue()
          : operator.value;
      if (operator.type === 'not') return actual !== value;
      if (operator.type === 'in') {
        const list = Array.isArray(value) ? value : [value];
        return list.includes(actual);
      }
      throw new Error(`op unsupported in test fake: ${operator.type}`);
    }
    return actual === expected;
  });
}

function matchesWhere(row: object, where: Row | Row[]): boolean {
  const conditions = Array.isArray(where) ? where : [where];
  return conditions.some(condition => matchesCondition(row, condition));
}

describe('UsersService.updateByAdmin — ویرایش کامل کاربر توسط ادمین', () => {
  const admin = { id: 2 };

  interface HarnessOptions {
    clubRows?: ClubRow[];
    /** اگر ست شود، به‌روزرسانی باشگاه داخل تراکنش همین خطا را می‌دهد */
    clubUpdateError?: Error;
  }

  function buildHarness(
    target = {
      id: 3,
      fullName: 'علی رضایی',
      phone: '09990000222',
      roles: [Role.User],
      isActive: true,
    },
    extraUsers: Array<Record<string, string | number>> = [],
    options: HarnessOptions = {},
  ) {
    // «دیتابیس» حافظه‌ای: فقط commit تراکنش این state را تغییر می‌دهد.
    const store: { user: Row; club: ClubRow[] } = {
      user: { ...target },
      club: options.clubRows ?? [
        {
          id: 'club-1',
          customerId: target.id,
          fullName: target.fullName,
          phone: target.phone,
        },
      ],
    };

    let bufUser: Row | null = null;
    let bufClub: ClubRow[] | null = null;

    const userTxRepo = {
      save: jest.fn(async (entity: Row) => {
        if (!bufUser) throw new Error('save outside transaction');
        Object.assign(bufUser, structuredClone(entity));
        return bufUser;
      }),
    };
    const clubTxRepo = {
      find: jest.fn(async ({ where }: { where: Row | Row[] }) => {
        if (!bufClub) throw new Error('find outside transaction');
        return bufClub.filter(row => matchesWhere(row, where));
      }),
      update: jest.fn(async (criteria: Row, patch: Row) => {
        if (!bufClub) throw new Error('update outside transaction');
        if (options.clubUpdateError) throw options.clubUpdateError;
        let touched = 0;
        for (const row of bufClub) {
          if (matchesCondition(row, criteria)) {
            Object.assign(row, patch);
            touched += 1;
          }
        }
        return { affected: touched };
      }),
    };

    const txManager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === ClubCustomer ? clubTxRepo : userTxRepo,
      ),
    };

    const usersRepository = {
      findOne: jest.fn(
        async ({ where }: { where: Record<string, string | number> }) => {
          if ('phone' in where) {
            return (
              extraUsers.find(u => u.phone === where.phone) ??
              (where.phone === store.user.phone ? { ...store.user } : null)
            );
          }
          if ('nationalCode' in where) {
            return (
              extraUsers.find(u => u.nationalCode === where.nationalCode) ??
              null
            );
          }
          return where.id === target.id ? { ...store.user } : null;
        },
      ),
      // مسیر autocommit قدیمی؛ اگر سرویس بیرون از تراکنش بنویسد، تست
      // رول‌بک باید بشکند، پس این تابع مستقیم روی store می‌نویسد.
      save: jest.fn(async (entity: Row) => {
        Object.assign(store.user, entity);
        return store.user;
      }),
      manager: {
        transaction: jest.fn(
          async (callback: (manager: unknown) => Promise<unknown>) => {
            bufUser = { ...store.user };
            bufClub = store.club.map(row => ({ ...row }));
            const result = await callback(txManager);
            // commit فقط اگر callback خطا ندهد — معنای واقعی تراکنش.
            store.user = bufUser;
            store.club = bufClub;
            bufUser = null;
            bufClub = null;
            return result;
          },
        ),
      },
    };

    const clubCustomerRepository = {
      update: jest.fn(),
    };

    const service = new UsersService(
      usersRepository as never,
      undefined,
      clubCustomerRepository as never,
    );

    return {
      service,
      store,
      usersRepository,
      clubCustomerRepository,
      userTxRepo,
      clubTxRepo,
      txManager,
    };
  }

  it('نام، شمارهٔ فارسی، تاریخ تولد و نقش‌ها را ذخیره و باشگاه را همگام میکند', async () => {
    const { service, store, clubTxRepo, usersRepository } = buildHarness();

    const saved = await service.updateByAdmin(
      3,
      {
        fullName: '  علی رضایی‌نژاد  ',
        phone: '۰۹۱۲۳۳۳۴۴۵۵',
        birthDate: new Date('1990-06-22'),
        roles: [Role.User, Role.Barber],
      },
      admin,
    );

    expect(saved.fullName).toBe('علی رضایی‌نژاد');
    expect(saved.phone).toBe('09123334455');
    expect(saved.roles).toEqual([Role.User, Role.Barber]);
    expect(usersRepository.manager.transaction).toHaveBeenCalledTimes(1);
    expect(clubTxRepo.update).toHaveBeenCalledWith(
      { id: expect.objectContaining({ type: 'in' }) },
      { phone: '09123334455', fullName: 'علی رضایی‌نژاد' },
    );
    expect(store.club[0].phone).toBe('09123334455');
    expect(store.club[0].fullName).toBe('علی رضایی‌نژاد');
    expect(store.user.phone).toBe('09123334455');
  });

  it('شماره تکراری برای کاربر دیگر Conflict و کد ملی نامعتبر BadRequest میدهد', async () => {
    const { service, store, usersRepository } = buildHarness(undefined, [
      { id: 8, phone: '09121112233' },
    ]);

    await expect(
      service.updateByAdmin(3, { phone: '09121112233' }, admin),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.updateByAdmin(3, { nationalCode: '1234567890' }, admin),
    ).rejects.toThrow(BadRequestException);
    expect(usersRepository.save).not.toHaveBeenCalled();
    expect(usersRepository.manager.transaction).not.toHaveBeenCalled();
    expect(store.user.phone).toBe('09990000222');
  });

  it('ادمین نمی‌تواند نقش خودش را بردارد یا حسابش را غیرفعال کند', async () => {
    const { service } = buildHarness({
      id: 2,
      fullName: 'مدیر',
      phone: '09990000111',
      roles: [Role.User, Role.Admin],
      isActive: true,
    });

    await expect(
      service.updateByAdmin(2, { roles: [Role.User] }, admin),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.updateByAdmin(2, { isActive: false }, admin),
    ).rejects.toThrow(BadRequestException);
  });

  it('غیرفعال‌سازی و تغییر نقش کاربر دیگر را اعمال میکند', async () => {
    const { service, store } = buildHarness();

    const saved = await service.updateByAdmin(
      3,
      { isActive: false, roles: [Role.Admin] },
      admin,
    );

    expect(saved.isActive).toBe(false);
    expect(saved.roles).toEqual([Role.Admin]);
    expect(store.user.isActive).toBe(false);
  });

  it('کاربر ناموجود NotFound میدهد', async () => {
    const { service } = buildHarness();
    await expect(
      service.updateByAdmin(123, { fullName: 'نام' }, admin),
    ).rejects.toThrow(NotFoundException);
  });

  it('خطای نوشت باشگاه، ذخیرهٔ شمارهٔ کاربر را هم رول‌بک میکند', async () => {
    const { service, store, usersRepository } = buildHarness(undefined, [], {
      clubUpdateError: new Error('club write failed'),
    });

    await expect(
      service.updateByAdmin(3, { phone: '09123334455' }, admin),
    ).rejects.toThrow('club write failed');

    // مهم‌ترین ادعای رفع item 9: شمارهٔ کاربر نباید کامیت‌شده باقی بماند.
    expect(store.user.phone).toBe('09990000222');
    expect(store.club[0].phone).toBe('09990000222');
    // نوشت بیرون از تراکنش (مسیر باگ‌دار قدیمی) نباید اصلاً رخ داده باشد.
    expect(usersRepository.save).not.toHaveBeenCalled();
  });

  it('تلاش مجدد روی ویرایشِ نیمه‌کارهٔ قدیمی، ناسازگاری باشگاه را ترمیم میکند', async () => {
    // وضعیت خرابِ باقی‌مانده از باگ قدیمی: کاربر شمارهٔ جدید دارد ولی
    // رکوردهای باشگاه هنوز شمارهٔ قدیمی را نگه داشته‌اند.
    const { service, store, clubTxRepo } = buildHarness(
      {
        id: 3,
        fullName: 'علی رضایی',
        phone: '09123334455',
        roles: [Role.User],
        isActive: true,
      },
      [],
      {
        clubRows: [
          {
            id: 'club-1',
            customerId: 3,
            fullName: 'علی رضایی',
            phone: '09990000222',
          },
          {
            id: 'club-2',
            customerId: 3,
            fullName: 'علی رضایی',
            phone: '09990000222',
          },
        ],
      },
    );

    // ادمین دقیقاً همان ویرایش قبلی را تکرار میکند؛ در کد قدیمی این
    // درخواست «بدون تغییر» حساب می‌شد و ناسازگاری ابدی می‌ماند.
    await service.updateByAdmin(3, { phone: '09123334455' }, admin);

    expect(clubTxRepo.update).toHaveBeenCalledTimes(1);
    expect(store.club.map(row => row.phone)).toEqual([
      '09123334455',
      '09123334455',
    ]);
  });

  it('اگر رکوردهای باشگاه از قبل همگام باشند، نوشتِ بی‌دلیل انجام نمی‌شود', async () => {
    const { service, clubTxRepo } = buildHarness(
      {
        id: 3,
        fullName: 'علی رضایی',
        phone: '09123334455',
        roles: [Role.User],
        isActive: true,
      },
      [],
      {
        clubRows: [
          {
            id: 'club-1',
            customerId: 3,
            fullName: 'علی رضایی',
            phone: '09123334455',
          },
        ],
      },
    );

    await service.updateByAdmin(3, { phone: '09123334455' }, admin);

    expect(clubTxRepo.find).toHaveBeenCalled();
    expect(clubTxRepo.update).not.toHaveBeenCalled();
  });
});
