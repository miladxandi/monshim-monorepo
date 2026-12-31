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
import {
  MAX_SERVICE_DURATION_MINUTES,
  MAX_SERVICE_PRICE,
  MIN_DEPOSIT_PRICE,
  MIN_SERVICE_PRICE,
} from 'src/common/pricing-band';
import { NormalizeNumber, toPersianDigits } from 'src/common/utils/digits.util';

// Re-exported for existing importers (`services.service.ts`,
// `register-barber.dto.ts`). The values now come from
// `packages/contracts/pricing/band.json` — do not redeclare them here.
export {
  MAX_SERVICE_DURATION_MINUTES,
  MAX_SERVICE_PRICE,
  MIN_DEPOSIT_PRICE,
  MIN_SERVICE_PRICE,
};
// حداکثر بیعانه: ۳۰٪ مبلغ کل
export const DEPOSIT_MAX_RATIO = 0.3;

export class CreateServiceDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @NormalizeNumber()
  @IsNumber()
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
