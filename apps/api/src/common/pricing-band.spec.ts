import * as fs from 'node:fs';
import * as path from 'node:path';

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  MAX_SERVICE_PRICE,
  MIN_SERVICE_PRICE,
  MONEY_COLUMN_MAX_REPRESENTABLE,
  pricingBand,
} from 'src/common/pricing-band';
import { CreateServiceDto } from 'src/services/dto/create-service.dto';

const GATE_SQL = path.join(
  __dirname,
  '..',
  '..',
  'sql',
  'PRE-DEPLOY-CHECK.sql',
);

/**
 * The money-column statement inside the pre-deploy gate. Splitting on `;` keeps
 * this test bound to the statement rather than to its line numbers or comments.
 */
function moneyGateStatement(): string {
  const sql = fs.readFileSync(GATE_SQL, 'utf8');
  const statement = sql
    .split(';')
    .find(
      chunk => chunk.includes('q.pair') && chunk.includes('SUBSTRING_INDEX'),
    );
  if (!statement) {
    throw new Error(
      'PRE-DEPLOY-CHECK.sql no longer contains the money-column statement this spec binds',
    );
  }
  return statement;
}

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

  it('binds the gate SQL demands to the contract instead of a second copy', () => {
    const statement = moneyGateStatement();

    const scaleDemand = statement.match(/NUMERIC_SCALE\s*<>\s*(\d+)/);
    const digitsDemand = statement.match(
      /NUMERIC_PRECISION\s*-\s*(?:\w+\.)?NUMERIC_SCALE\s*<\s*(\d+)/,
    );
    expect(scaleDemand).not.toBeNull();
    expect(digitsDemand).not.toBeNull();

    expect(Number(scaleDemand?.[1])).toBe(pricingBand.storage.scale);
    expect(Number(digitsDemand?.[1])).toBe(
      String(pricingBand.servicePrice.max).length,
    );
  });

  it('asserts the scale as well as the integer digits', () => {
    const statement = moneyGateStatement();
    expect(statement).toContain('WRONG_SCALE');
    expect(statement).toContain("'decimal'");
  });

  it('covers exactly the money columns named by the contract', () => {
    const statement = moneyGateStatement();
    const pairs = [...statement.matchAll(/'(\w+)\.(\w+)'/g)].map(
      m => `${m[1]}.${m[2]}`,
    );
    expect(new Set(pairs)).toEqual(new Set(pricingBand.storage.columns));
  });

  it('keeps the migration runner able to scrape these requirements', () => {
    const sql = fs.readFileSync(GATE_SQL, 'utf8');
    // Same expression as apps/api/scripts/apply-migrations.js.
    const scraped = new Set(
      [...sql.matchAll(/'(\w+)\.(\w+)[^']*'/g)].map(m => `${m[1]}.${m[2]}`),
    );
    for (const column of pricingBand.storage.columns) {
      expect(scraped.has(column)).toBe(true);
    }
  });
});
