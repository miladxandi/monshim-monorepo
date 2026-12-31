// service.entity.ts
import { User } from 'src/users/entities/user.entity';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity()
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string; // نام خدمت (مثلاً "کوتاهی مو")

  // سقف قیمت ۱۰۰ میلیون تومان است؛ decimal(10,2) فقط تا ۹۹٬۹۹۹٬۹۹۹٫۹۹
  // جا می‌گیرد، پس دقت روی ۱۱ رقم تنظیم شده است.
  // Money columns stay DECIMAL(10,2) in production: the price ceiling
  // (packages/contracts/pricing/band.json) is derived from that width so that no
  // schema migration is required. bookings.price is DECIMAL(10,2) too and the
  // service price is copied onto the booking row, so raising either the column
  // or the ceiling without the other re-creates a validation-wider-than-storage
  // 500 on the booking path.
  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
  })
  price: number; // مبلغ کل سرویس

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  depositPrice?: number | null; // مبلغ بیعانه

  @Column({ type: 'int' })
  durationMinutes: number; // مدت زمان به دقیقه

  @Column({ default: true })
  isActive: boolean;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'barber_id' })
  barber: User;

  @Column({ name: 'barber_id' })
  barberId: number;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
}
