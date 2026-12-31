import {
  Allow,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { NormalizeNumber } from 'src/common/utils/digits.util';

// حداقل بیعانه: ۱۰۰ هزار تومان
export const MIN_DEPOSIT_PRICE = 100_000;
// حداقل مبلغ هر خدمت: ۱۰۰ هزار تومان
export const MIN_SERVICE_PRICE = 100_000;
// سقف قیمت (خدمت و بیعانه): ۱۰۰ میلیون تومان
export const MAX_SERVICE_PRICE = 100_000_000;
// حداکثر بیعانه: ۳۰٪ مبلغ کل
export const DEPOSIT_MAX_RATIO = 0.3;
// حداکثر مدت زمان هر خدمت: ۲۴ ساعت
export const MAX_SERVICE_DURATION_MINUTES = 24 * 60;

export class CreateServiceDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @NormalizeNumber()
  @IsNumber()
  @Min(MIN_SERVICE_PRICE, {
    message: 'حداقل مبلغ هر خدمت ۱۰۰ هزار تومان است',
  })
  @Max(MAX_SERVICE_PRICE, {
    message: 'حداکثر مبلغ هر خدمت ۱۰۰ میلیون تومان است',
  })
  price: number;

  @IsOptional()
  @NormalizeNumber()
  @IsNumber()
  @Min(MIN_DEPOSIT_PRICE, {
    message: 'حداقل مبلغ بیعانه ۱۰۰ هزار تومان است',
  })
  @Max(MAX_SERVICE_PRICE, {
    message: 'حداکثر مبلغ بیعانه ۱۰۰ میلیون تومان است',
  })
  depositPrice?: number;

  @NormalizeNumber()
  @IsNumber()
  @Min(1, { message: 'مدت زمان خدمت باید حداقل ۱ دقیقه باشد' })
  @Max(MAX_SERVICE_DURATION_MINUTES, {
    message: 'مدت زمان خدمت نمی‌تواند بیشتر از ۲۴ ساعت باشد',
  })
  durationMinutes: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @Allow()
  barberId?: number;
}
