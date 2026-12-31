import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  MAX_SERVICE_PRICE,
  MIN_SERVICE_PRICE,
  MONEY_COLUMN_MAX_REPRESENTABLE,
  pricingBand,
} from 'src/common/pricing-band';
import { CreateServiceDto } from 'src/services/dto/create-service.dto';

/**
 * Guards the price band against the failure class that reached `main` twice:
 * a declared maximum that the storage layer cannot hold.
 *
 * Money columns in production are DECIMAL(10,2) — verified against
 * information_schema on 2026-12-31 — and `bookings.price` has the same width while
 * the service price is copied onto the booking row, so a ceiling above
 * 99,999,999.99 does not fail at validation, it fails later as MySQL error 1264.
 */
describe('shared price band', () => {
  it('keeps the declared ceiling representable in the existing decimal columns', () => {
    expect(pricingBand.storage.precision).toBe(10);
    expect(pricingBand.storage.scale).toBe(2);
    expect(MAX_SERVICE_PRICE).toBeLessThanOrEqual(
      MONEY_COLUMN_MAX_REPRESENTABLE,
    );
    expect(MAX_SERVICE_PRICE).toBeLessThan(100_000_000);
  });

  it('keeps the band ordered and positive', () => {
    expect(MIN_SERVICE_PRICE).toBeGreaterThan(0);
    expect(MIN_SERVICE_PRICE).toBeLessThan(MAX_SERVICE_PRICE);
    expect(pricingBand.depositPrice.max).toBe(MAX_SERVICE_PRICE);
  });

  it('names every money column that shares the constraint', () => {
    expect(pricingBand.storage.columns).toEqual(
      expect.arrayContaining([
        'service.price',
        'service.depositPrice',
        'bookings.price',
      ]),
    );
  });

  it('accepts the ceiling and rejects one above it on the DTO path', async () => {
    const atCeiling = plainToInstance(CreateServiceDto, {
      name: 'خیار',
      price: MAX_SERVICE_PRICE,
      durationMinutes: 30,
    });
    expect(await validate(atCeiling)).toEqual([]);

    const aboveCeiling = plainToInstance(CreateServiceDto, {
      name: 'خیار',
      price: MAX_SERVICE_PRICE + 1,
      durationMinutes: 30,
    });
    const errors = await validate(aboveCeiling);
    const priceError = errors.find(e => e.property === 'price');
    expect(priceError).toBeDefined();
    expect(Object.keys(priceError?.constraints ?? {})).toContain('max');
  });

  it('rejects a price below the floor on the DTO path', async () => {
    const belowFloor = plainToInstance(CreateServiceDto, {
      name: 'خیار',
      price: MIN_SERVICE_PRICE - 1,
      durationMinutes: 30,
    });
    const errors = await validate(belowFloor);
    const priceError = errors.find(e => e.property === 'price');
    expect(Object.keys(priceError?.constraints ?? {})).toContain('min');
  });
});
