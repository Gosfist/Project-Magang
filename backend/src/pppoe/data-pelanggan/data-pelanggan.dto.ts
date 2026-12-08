import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpdatePppoeAccountDto {
  @IsString() pppoePackageId: string;
  @IsString() @MaxLength(64) @Matches(/^[A-Za-z0-9._@-]+$/, { message: 'Nama pengguna hanya boleh berisi huruf, angka, titik, garis bawah, @, dan tanda hubung.' }) username: string;
  @IsOptional() @IsString() @MinLength(6, { message: 'Kata sandi PPPoE minimal 6 karakter.' }) @MaxLength(64) password?: string;
  @IsString() @Matches(/^[1-9]\d*$/, { message: 'ODC / ODP wajib dipilih.' }) @MaxLength(100) odp: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) odpPort?: number | null;
  @IsOptional() @IsString() routerNasId?: string;
  @IsOptional() @IsBoolean() manualIsolated?: boolean;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class SaveAccountDto extends UpdatePppoeAccountDto {
  @IsString() @Matches(/\S/, { message: 'Nama pelanggan wajib diisi.' }) @MaxLength(150) customerName: string;
  @IsOptional() @IsString() @MaxLength(50) idCardNumber?: string;
  @IsOptional() @IsString() @MaxLength(500) idCardPhoto?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsIn(['PREPAID', 'POSTPAID']) subscriptionType?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(31) billingDay?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) discount?: number;
  @IsOptional() @IsIn(['none', 'prorate', 'full']) firstInvoice?: string;
  @IsOptional() @IsDateString() expiresAt?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsString() @Matches(/^[1-9]\d*$/, { message: 'Area wajib dipilih.' }) areaId: string;
}
