import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { BaleNotificationService } from 'src/bale/bale-notification.service';
import {
  BARBER_MODERATED_DIFF_KEYS,
  BARBER_MODERATED_FIELD_LABELS,
  BarberPendingChanges,
  BarberProfile,
  getBarberChangedFieldLabels,
} from 'src/barber/entities/barber.entity';
import { ClubCustomer } from 'src/club/entities/club-customer.entity';
import {
  applySearch,
  applySort,
  getPagination,
  QueryDto,
} from 'src/common/database/query';
import { Role } from 'src/common/enum/role.enum';
import { isDuplicateEntryError } from 'src/common/utils/db-error.util';
import {
  isValidIranianNationalCode,
  normalizeNationalCode,
} from 'src/common/utils/national-code.util';
import {
  isValidIranMobile,
  normalizeIranMobile,
} from 'src/common/utils/phone.util';
import { hasRole, normalizeRoles } from 'src/common/utils/roles.util';
import { EntityManager, In, Not, Repository } from 'typeorm';

import { AdminUpdateUserDto } from './dto/admin-update-user.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private usersRepository: Repository<User>,
    @Optional()
    @InjectRepository(BarberProfile)
    private barberProfileRepository?: Repository<BarberProfile>,
    @Optional()
    @InjectRepository(ClubCustomer)
    private clubCustomerRepository?: Repository<ClubCustomer>,
    @Optional()
    private readonly baleNotificationService?: BaleNotificationService,
  ) {}

  async create(createUserDto: CreateUserDto) {
    const { code: _code, ...safeData } = createUserDto;
    const user = this.usersRepository.create({
      ...safeData,
      roles: [Role.User],
      isActive: true,
    });

    return await this.usersRepository.save(user);
  }

  async createWithRoles(
    data: Partial<User>,
    roles: Role[],
    manager?: EntityManager,
  ): Promise<User> {
    const repository = manager
      ? manager.getRepository(User)
      : this.usersRepository;

    const user = repository.create({
      ...data,
      roles,
    });
    return repository.save(user);
  }

  async findWithPhone(phone: string) {
    return await this.usersRepository.findOne({
      where: { phone },
      relations: { city: true, province: true },
    });
  }

  async findWithNationalCode(nationalCode: string) {
    return await this.usersRepository.findOne({
      where: { nationalCode },
    });
  }

  async findWithPhoneWithPassword(phone: string) {
    return await this.usersRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.city', 'city')
      .leftJoinAndSelect('user.province', 'province')
      .where('user.phone = :phone', { phone })
      .addSelect('user.password')
      .getOne();
  }

  async findByIdWithPassword(id: number) {
    return this.usersRepository.findOne({ where: { id } });
  }

  async updatePassword(id: number, hashedPassword: string) {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) throw new NotFoundException('کاربر یافت نشد');
    user.password = hashedPassword;
    return this.usersRepository.save(user);
  }

  async findAll(query: QueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const qb = this.usersRepository.createQueryBuilder('user');

    // search
    applySearch(qb, query.search, ['user.fullName', 'user.phone']);

    // sort
    applySort(qb, query.sort, ['user.id', 'user.fullName', 'user.createdAt']);

    // pagination
    const { skip, take } = getPagination(page, limit);
    qb.skip(skip).take(take);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      pagination: {
        page: page,
        limit: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: number) {
    const payload = await this.usersRepository.findOne({
      where: { id },
      relations: { city: true, province: true },
    });
    return payload;
  }

  async findMe(id: number) {
    const payload = await this.usersRepository.findOne({
      where: { id },
      relations: { city: true, province: true, barberProfile: true },
    });
    if (!payload) return null;

    const profile = payload.barberProfile;
    if (
      profile?.isApproved &&
      profile.pendingStatus &&
      profile.pendingStatus !== 'none' &&
      profile.pendingChanges?.fullName
    ) {
      return {
        ...payload,
        fullName: profile.pendingChanges.fullName,
      };
    }

    return payload;
  }

  async findOneForViewer(id: number, viewer: { id: number; roles?: string[] }) {
    if (viewer.id !== id && !hasRole(viewer.roles, Role.Admin)) {
      throw new ForbiddenException('access denied');
    }
    const user =
      viewer.id === id && !hasRole(viewer.roles, Role.Admin)
        ? await this.findMe(id)
        : await this.findOne(id);
    if (!user) throw new NotFoundException();
    return user;
  }

  private async stageBarberFullNameIfNeeded(
    userEntity: User,
    dto: UpdateUserDto,
    byAdmin: boolean,
  ): Promise<{
    stagedFullName: string | null;
    shouldNotifyBale: boolean;
    changedFields: string[];
  }> {
    const profile = userEntity.barberProfile;
    if (
      byAdmin ||
      !profile?.isApproved ||
      dto.fullName === undefined ||
      !dto.fullName.trim() ||
      !this.barberProfileRepository
    ) {
      return {
        stagedFullName: null,
        shouldNotifyBale: false,
        changedFields: [],
      };
    }

    const previousPendingStatus = profile.pendingStatus || 'none';
    const previousDraft = profile.pendingChanges ?? {};
    const nextFullName = dto.fullName.trim();
    const draft: BarberPendingChanges = {
      ...previousDraft,
      fullName: nextFullName,
    };

    if (nextFullName === (userEntity.fullName ?? '').trim()) {
      delete draft.fullName;
    }

    const hasDiff = BARBER_MODERATED_DIFF_KEYS.some(
      key => draft[key] !== undefined,
    );
    const shouldNotifyBale = Boolean(
      hasDiff &&
      (previousPendingStatus !== 'pending' ||
        draft.fullName !== previousDraft.fullName),
    );
    const changedFields = hasDiff ? getBarberChangedFieldLabels(draft) : [];

    if (hasDiff) {
      draft.submittedAt = new Date().toISOString();
      profile.pendingChanges = draft;
      profile.pendingStatus = 'pending';
      profile.pendingRejectionReason = null;
    } else {
      profile.pendingChanges = null;
      profile.pendingStatus = 'none';
      profile.pendingRejectionReason = null;
    }

    await this.barberProfileRepository.save(profile);
    return { stagedFullName: nextFullName, shouldNotifyBale, changedFields };
  }

  async update(id: number, updateUserDto: UpdateUserDto, user: any) {
    const isAdmin = hasRole(user.roles, Role.Admin);
    if (user.id !== id && !isAdmin) {
      throw new ForbiddenException('access denied');
    }

    const userEntity = await this.usersRepository.findOne({
      where: { id },
      relations: { barberProfile: true },
    });

    if (!userEntity) throw new NotFoundException();

    const { stagedFullName, shouldNotifyBale, changedFields } =
      await this.stageBarberFullNameIfNeeded(
        userEntity,
        updateUserDto,
        isAdmin,
      );

    const unapprovedBarberChangedFullName = Boolean(
      !isAdmin &&
      userEntity.barberProfile &&
      !userEntity.barberProfile.isApproved &&
      updateUserDto.fullName !== undefined &&
      updateUserDto.fullName.trim() &&
      updateUserDto.fullName.trim() !== (userEntity.fullName ?? '').trim(),
    );

    if (
      unapprovedBarberChangedFullName &&
      userEntity.barberProfile?.rejectionReason &&
      this.barberProfileRepository
    ) {
      userEntity.barberProfile.rejectionReason = null;
      await this.barberProfileRepository.save(userEntity.barberProfile);
    }

    const safeDto = { ...updateUserDto };
    if (stagedFullName !== null) {
      delete safeDto.fullName;
    }

    Object.assign(userEntity, safeDto);
    const saved = await this.usersRepository.save(userEntity);

    if (shouldNotifyBale) {
      void this.baleNotificationService?.notifyBarberProfileEdited?.({
        userId: userEntity.id,
        changedFields,
        isApprovedBarber: true,
      });
    } else if (unapprovedBarberChangedFullName) {
      void this.baleNotificationService?.notifyBarberProfileEdited?.({
        userId: userEntity.id,
        changedFields: [BARBER_MODERATED_FIELD_LABELS.fullName],
        isApprovedBarber: false,
      });
    }

    return stagedFullName !== null
      ? { ...saved, fullName: stagedFullName }
      : saved;
  }

  async updateMe(updateUserDto: UpdateUserDto, user: any) {
    if (!user.id) {
      throw new ForbiddenException('access denied');
    }

    return this.update(user.id, updateUserDto, user);
  }

  /**
   * ویرایش کامل یک کاربر توسط مدیر: نام، شماره موبایل، ایمیل، کد ملی،
   * تاریخ تولد، نقش‌ها و وضعیت حساب.
   *
   * شماره/کد ملی اینجا دوباره نرمال می‌شوند تا سرویس مستقل از لایهٔ HTTP
   * هم درست کار کند؛ تغییر شماره، رکوردهای باشگاه مشتریانِ همان کاربر را
   * هم همگام می‌کند. هر دو نوشت (کاربر + باشگاه) در یک تراکنش انجام
   * می‌شود تا خطای نوشتِ باشگاه، شمارهٔ کاربر را کامیت‌شده باقی نگذارد؛
   * نوسان با رکورد واقعیِ `club_customers` سنجیده می‌شود تا تلاش مجدد،
   * ناسازگاریِ موجود را ترمیم کند.
   */
  async updateByAdmin(
    id: number,
    dto: AdminUpdateUserDto,
    admin: { id: number },
  ) {
    const userEntity = await this.usersRepository.findOne({ where: { id } });
    if (!userEntity) throw new NotFoundException('کاربر یافت نشد');

    if (id === admin.id) {
      if (dto.roles !== undefined && !hasRole(dto.roles, Role.Admin)) {
        throw new BadRequestException(
          'نمی‌توانید نقش مدیر را از حساب خودتان بردارید',
        );
      }
      if (dto.isActive === false) {
        throw new BadRequestException('نمی‌توانید حساب خود را غیرفعال کنید');
      }
    }

    const patch: Partial<User> = {};

    if (dto.fullName !== undefined) {
      patch.fullName = dto.fullName?.trim() || userEntity.fullName;
    }

    if (dto.email !== undefined) patch.email = dto.email;

    if (dto.birthDate !== undefined) patch.birthDate = dto.birthDate;

    if (dto.isActive !== undefined) patch.isActive = dto.isActive;

    if (dto.roles !== undefined) patch.roles = normalizeRoles(dto.roles);

    if (dto.nationalCode !== undefined) {
      if (dto.nationalCode === null) {
        patch.nationalCode = null;
      } else {
        const cleanNc = normalizeNationalCode(dto.nationalCode);
        if (!isValidIranianNationalCode(cleanNc)) {
          throw new BadRequestException('کد ملی وارد شده معتبر نیست');
        }
        const existingNc = await this.usersRepository.findOne({
          where: { nationalCode: cleanNc },
        });
        if (existingNc && existingNc.id !== id) {
          throw new ConflictException(
            'این کد ملی قبلاً برای کاربر دیگری ثبت شده است',
          );
        }
        patch.nationalCode = cleanNc;
      }
    }

    let nextPhone: string | null = null;
    if (dto.phone !== undefined) {
      const normalized = String(normalizeIranMobile(dto.phone));
      if (!isValidIranMobile(normalized)) {
        throw new BadRequestException('شماره موبایل معتبر نیست');
      }
      if (normalized !== userEntity.phone) {
        const owner = await this.usersRepository.findOne({
          where: { phone: normalized },
        });
        if (owner && owner.id !== id) {
          throw new ConflictException(
            'این شماره قبلاً برای کاربر دیگری در سامانه ثبت شده است',
          );
        }
        nextPhone = normalized;
        patch.phone = normalized;
      }
    }

    // مقدارهای هدف همگام‌سازی باشگاه از وضعیت نهایی همان درخواست ساخته
    // می‌شوند؛ مقایسهٔ نوسان (drift) بعداً با رکوردهای واقعیِ `club_customers`
    // انجام می‌شود، نه با `userEntity.phone` که پیش‌خوانی شده است.
    const clubPatch: { fullName?: string; phone?: string } = {};
    if (dto.phone !== undefined) {
      clubPatch.phone = nextPhone ?? userEntity.phone;
    }
    if (patch.fullName !== undefined) clubPatch.fullName = patch.fullName;

    let saved: User;
    try {
      saved = await this.usersRepository.manager.transaction(async manager => {
        const result = await manager.getRepository(User).save({
          ...userEntity,
          ...patch,
        });

        if (this.clubCustomerRepository && Object.keys(clubPatch).length > 0) {
          const clubRepo = manager.getRepository(ClubCustomer);
          // فقط رکوردهایی که واقعاً با مقدار نهایی نوسان دارند به‌روزرسانی
          // می‌شوند؛ به همین دلیل تکرار یک ویرایشِ نیمه‌کارهٔ قدیمی،
          // ناسازگاری موجود را ترمیم می‌کند (به‌جای «بدون تغییر» رد شدن).
          const driftWhere = [
            ...(clubPatch.phone !== undefined
              ? [{ customerId: id, phone: Not(clubPatch.phone) }]
              : []),
            ...(clubPatch.fullName !== undefined
              ? [{ customerId: id, fullName: Not(clubPatch.fullName) }]
              : []),
          ];
          const drifted = await clubRepo.find({ where: driftWhere });
          if (drifted.length > 0) {
            await clubRepo.update(
              { id: In(drifted.map(customer => customer.id)) },
              clubPatch,
            );
          }
        }

        return result;
      });
    } catch (error) {
      if (isDuplicateEntryError(error)) {
        throw new ConflictException(
          'شماره، ایمیل یا کد ملی وارد شده قبلاً ثبت شده است',
        );
      }
      throw error;
    }

    return saved;
  }

  async remove(id: number) {
    const user = await this.usersRepository.findOne({
      where: { id },
    });

    if (!user) throw new NotFoundException();

    /**
     * در production (`synchronize=false`) قید FK روی `club_customers.customer_id`
     * وجود ندارد؛ حذف hard حساب کاربری، رکوردهای باشگاه را «یتیم» می‌گذاشت و
     * نوبتِ دستیِ بعدیِ آرایشگر روی چنین رکوردی با خطای کلید خارجی روی
     * `bookings.customer_id` شکست می‌خورد (۵۰۰). پس رکوردهای باشگاهِ همین
     * حساب — نزد همهٔ آرایشگرها — قبل از حذف، درون همان تراکنش پاک می‌شوند.
     */
    return this.usersRepository.manager.transaction(async manager => {
      await manager.getRepository(ClubCustomer).delete({ customerId: id });

      return manager.getRepository(User).delete(id);
    });
  }
}
