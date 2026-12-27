import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from 'src/common/enum/role.enum';

import { UsersService } from './users.service';

describe('UsersService.updateByAdmin — ویرایش کامل کاربر توسط ادمین', () => {
  const admin = { id: 2 };

  function buildHarness(
    target = {
      id: 3,
      fullName: 'علی رضایی',
      phone: '09990000222',
      roles: [Role.User],
      isActive: true,
    },
    extraUsers: Array<Record<string, string | number>> = [],
  ) {
    const usersRepository = {
      findOne: jest.fn(
        async ({ where }: { where: Record<string, string | number> }) => {
          if ('phone' in where) {
            return (
              extraUsers.find(u => u.phone === where.phone) ??
              (where.phone === target.phone ? target : null)
            );
          }
          if ('nationalCode' in where) {
            return (
              extraUsers.find(u => u.nationalCode === where.nationalCode) ??
              null
            );
          }
          return where.id === target.id ? { ...target } : null;
        },
      ),
      save: jest.fn(async (user: unknown) => user),
    };
    const clubCustomerRepository = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    const service = new UsersService(
      usersRepository as never,
      undefined,
      clubCustomerRepository as never,
    );

    return { service, usersRepository, clubCustomerRepository };
  }

  it('نام، شمارهٔ فارسی، تاریخ تولد و نقش‌ها را ذخیره و باشگاه را همگام میکند', async () => {
    const { service, clubCustomerRepository } = buildHarness();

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
    expect(clubCustomerRepository.update).toHaveBeenCalledWith(
      { customerId: 3 },
      { phone: '09123334455', fullName: 'علی رضایی‌نژاد' },
    );
  });

  it('شماره تکراری برای کاربر دیگر Conflict و کد ملی نامعتبر BadRequest میدهد', async () => {
    const { service, usersRepository } = buildHarness(undefined, [
      { id: 8, phone: '09121112233' },
    ]);

    await expect(
      service.updateByAdmin(3, { phone: '09121112233' }, admin),
    ).rejects.toThrow(ConflictException);

    await expect(
      service.updateByAdmin(3, { nationalCode: '1234567890' }, admin),
    ).rejects.toThrow(BadRequestException);
    expect(usersRepository.save).not.toHaveBeenCalled();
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
    const { service } = buildHarness();

    const saved = await service.updateByAdmin(
      3,
      { isActive: false, roles: [Role.Admin] },
      admin,
    );

    expect(saved.isActive).toBe(false);
    expect(saved.roles).toEqual([Role.Admin]);
  });

  it('کاربر ناموجود NotFound میدهد', async () => {
    const { service } = buildHarness();
    await expect(
      service.updateByAdmin(123, { fullName: 'نام' }, admin),
    ).rejects.toThrow(NotFoundException);
  });
});
