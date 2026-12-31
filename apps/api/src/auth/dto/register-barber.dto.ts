// src/auth/dto/register-barber.dto.ts
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ACTIVITY_TYPE_ERROR_MESSAGE,
  ACTIVITY_TYPE_VALUES,
} from 'src/barber/activity-types';
import {
  MAX_SERVICE_DURATION_MINUTES,
  MAX_SERVICE_PRICE,
  MIN_DEPOSIT_PRICE,
  MIN_SERVICE_PRICE,
} from 'src/common/pricing-band';
import {
  NormalizeDigits,
  NormalizeNumber,
  toPersianDigits,
} from 'src/common/utils/digits.util';
import { CreateUserDto } from 'src/users/dto/create-user.dto';

class ServiceInputDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @NormalizeNumber()
  @IsNumber()
  @IsNotEmpty()
  @Min(MIN_SERVICE_PRICE, {
    message: `حداقل مبلغ هر خدمت ${toPersianDigits(MIN_SERVICE_PRICE)} تومان است`,
  })
  @Max(MAX_SERVICE_PRICE, {
    message: `حداکثر مبلغ هر خدمت ${toPersianDigits(MAX_SERVICE_PRICE)} تومان است`,
  })
  price: number;

  @IsOptional()
  @NormalizeNumber()
  @IsNumber()
  @Min(MIN_DEPOSIT_PRICE, {
    message: `حداقل مبلغ بیعانه ${toPersianDigits(MIN_DEPOSIT_PRICE)} تومان است`,
  })
  @Max(MAX_SERVICE_PRICE, {
    message: `حداکثر مبلغ بیعانه ${toPersianDigits(MAX_SERVICE_PRICE)} تومان است`,
  })
  depositPrice?: number;

  @NormalizeNumber()
  @IsNumber()
  @IsNotEmpty()
  @Min(1, { message: 'مدت زمان خدمت باید حداقل ۱ دقیقه باشد' })
  @Max(MAX_SERVICE_DURATION_MINUTES, {
    message: 'مدت زمان خدمت نمی‌تواند بیشتر از ۲۴ ساعت باشد',
  })
  durationMinutes: number;
}

// auth/dto/register-barber.dto.ts
export class RegisterBarberDto extends CreateUserDto {
  @IsString()
  @IsNotEmpty()
  salonName: string;

  // فهرست مقادیر مجاز در `src/barber/activity-types.ts` تعریف شده تا مسیر
  // ثبت‌نام و مسیر ویرایش پروفایل از یک منبع مشترک استفاده کنند.
  @IsIn(ACTIVITY_TYPE_VALUES, { message: ACTIVITY_TYPE_ERROR_MESSAGE })
  @IsNotEmpty({ message: 'انتخاب نوع فعالیت سالن اجباری است' })
  activityType: string;

  declare provinceId: number;

  declare cityId: number;

  @IsString()
  @IsNotEmpty()
  address: string;

  @IsOptional()
  @IsString()
  profileImage?: string; // حالا مسیر فایل ذخیره شده

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  portfolioImages?: string[]; // آرایه‌ای از مسیرهای فایل

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceInputDto)
  services?: ServiceInputDto[];

  @IsOptional()
  @NormalizeDigits()
  @IsString()
  referralCode?: string; // کد معرف آرایشگر دعوت کننده
}
export class CreateBarberDto {}
