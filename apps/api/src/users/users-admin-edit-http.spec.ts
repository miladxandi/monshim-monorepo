import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from 'src/common/enum/role.enum';
import { AuthGuard } from 'src/common/guards/auth.guard';
import request from 'supertest';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/**
 * تست مسیر HTTP «ویرایش کامل کاربر توسط ادمین»:
 * فقط ادمین، نرمال‌سازی شمارهٔ فارسی، پایپ‌لاین واقعی `main.ts`.
 */
describe('PATCH /users/:id/admin — ویرایش کاربر (مسیر HTTP)', () => {
  let app: INestApplication;
  let viewerRoles: Role[];
  let receivedDto: Record<string, unknown> | null;

  beforeAll(async () => {
    const service = {
      updateByAdmin: jest.fn(
        async (id: number, dto: Record<string, unknown>) => {
          receivedDto = { id, ...dto };
          return { id, ...dto };
        },
      ),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: service }],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: (context: any) => {
          context.switchToHttp().getRequest().user = {
            id: 1,
            roles: viewerRoles,
          };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    receivedDto = null;
  });

  it('ادمین ویرایش کامل را با شمارهٔ نرمال‌شده ثبت میکند', async () => {
    viewerRoles = [Role.Admin];

    const full = await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({
        fullName: 'علی رضایی',
        phone: '۹۱۲۳۳۳۴۴۵۵',
        birthDate: '1990-06-22',
        roles: ['user', 'barber'],
        isActive: true,
      });
    expect(full.status).toBe(200);

    expect(receivedDto).toMatchObject({
      id: 3,
      phone: '09123334455',
      roles: ['user', 'barber'],
      isActive: true,
    });
    expect(full.body.fullName).toBe('علی رضایی');
  });

  it('تاریخ تولد null پذیرفته و به سرویس پاس داده میشود', async () => {
    viewerRoles = [Role.Admin];

    await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({ birthDate: null })
      .expect(200);

    expect(receivedDto).toMatchObject({ birthDate: null });
  });

  it('کاربر عادی ۴۰۳ میگیرد', async () => {
    viewerRoles = [Role.User];

    await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({ fullName: 'هرچیز' })
      .expect(403);

    expect(receivedDto).toBeNull();
  });

  it('شمارهٔ نامعتبر، نقش ناشناخته، نقش خالی و فیلد ناشناخته ۴۰۰ میگیرند', async () => {
    viewerRoles = [Role.Admin];

    const invalidPhone = await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({ phone: '12345' })
      .expect(400);
    expect(JSON.stringify(invalidPhone.body)).toContain(
      'شماره موبایل معتبر نیست',
    );

    await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({ roles: ['superuser'] })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({ roles: [] })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/users/3/admin')
      .send({ password: 'x' })
      .expect(400);
  });
});
