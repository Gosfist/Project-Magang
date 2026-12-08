import type { PrismaService } from '../../prisma/prisma.service.js';
import type { RadiusService } from '../shared/radius.service.js';
import type { SecretService } from '../shared/secret.service.js';
import type { PppoeNetworkService } from '../shared/pppoe-network.service.js';
import { DataPelangganService } from './data-pelanggan.service.js';
import type { SaveAccountDto } from './data-pelanggan.dto.js';
import { Prisma } from '@prisma/client';
vi.mock('./id-card-photo.js', () => ({ validateIdCardPhoto: vi.fn().mockResolvedValue(undefined) }));

describe('PPPoE billing and account deactivation', () => {
  function setup() {
    const pkg = { id: 1n, price: 300000n, costPrice: 0n, validityDays: 30, isActive: true };
    const current = { idCardNumber: '1234567890123456', manualIsolated: false, terminatedAt: null as Date | null, id: 2n, pppoePackageId: 1n, username: 'andi', password: 'encrypted', routerNasId: 3, isActive: true };
    const invoice = { create: vi.fn().mockResolvedValue({}) };
    const tx = {
      psbOrder: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      mainCore: { findFirst: vi.fn().mockImplementation(async ({ where }) => where.parentId ? null : { id: 4n, spesifikasi: { jenis_splitter: '1:4' } }) },
      paymentPromise: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      radacct: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      invoice,
      pppoeAccount: {
        findUnique: vi.fn().mockResolvedValue(current),
        findFirst: vi.fn().mockResolvedValue(null),
        aggregate: vi.fn().mockResolvedValue({ _max: { customerNumber: null } }),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...data, id: 2n, package: pkg })),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...current, ...data, package: pkg })),
      },
    };
    let committed = false;
    const prisma = {
      psbOrder: { findFirst: vi.fn().mockResolvedValue(null) },
      appSetting: { findMany: vi.fn().mockResolvedValue([]) },
      mainCore: { findFirst: vi.fn().mockResolvedValue({ id: 4n }) },
      pppoePackage: { findUnique: vi.fn().mockResolvedValue(pkg) },
      pppoeAccount: { findUnique: vi.fn().mockResolvedValue(current) },
      $transaction: vi.fn().mockImplementation(async (action) => { const result = await action(tx); committed = true; return result; }),
    };
    const radius = { sync: vi.fn().mockResolvedValue(undefined) };
    const secrets = { encrypt: () => 'encrypted', decrypt: () => 'password' };
    const network = { disconnect: vi.fn().mockImplementation(async () => {
      expect(committed).toBe(true); // Aksi router dijalankan setelah perubahan RADIUS tersimpan.
      return { completed: 1, warnings: [] };
    }) };
    const service = new DataPelangganService(prisma as unknown as PrismaService, radius as unknown as RadiusService, secrets as unknown as SecretService, network as unknown as PppoeNetworkService);
    const dto = { pppoePackageId: '1', customerName: 'Andi', username: 'andi', password: 'password', subscriptionType: 'PREPAID', billingDay: 1, discount: 10000, routerNasId: '3', firstInvoice: 'prorate', isActive: true } as SaveAccountDto;
    Object.assign(dto, { phone: '08123456789', idCardNumber: '1234567890123456', idCardPhoto: 'id-cards/test.png', address: 'Alamat pelanggan', odp: '4' });
    return { service, dto, invoice, network, radius, tx, prisma, current };
  }
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 8, 16, 0, 0, 0)); });
  afterEach(() => vi.useRealTimers());

  it('keeps the KTP reserved and refuses identity replacement', async () => {
    const { service, dto, tx } = setup();
    await expect(service.updateAccount('2', { ...dto, idCardNumber: '9999999999999999' })).rejects.toThrow('KTP');
    expect(tx.pppoeAccount.update).not.toHaveBeenCalled();
  });
  it('updates only PPPoE fields through the restricted edit and reloads the previous RADIUS session', async () => {
    const { service, dto, tx, radius, network } = setup();
    const result = await service.updatePppoeAccount('2', {
      ...dto, username: 'andi-baru', password: undefined, odpPort: 2,
    });
    const data = tx.pppoeAccount.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ username: 'andi-baru', routerNasId: 3, odp: '4', odpPort: 2, pppoePackageId: 1n });
    for (const field of ['password', 'customerName', 'phone', 'address', 'areaId', 'idCardNumber', 'idCardPhoto', 'subscriptionType', 'billingDay', 'discount']) {
      expect(data).not.toHaveProperty(field);
    }
    expect(result).not.toHaveProperty('account');
    expect(radius.sync).toHaveBeenCalledWith(tx, expect.objectContaining({ username: 'andi-baru' }), 'andi');
    expect(network.disconnect).toHaveBeenCalledWith('andi', 3);
  });
  it('keeps a terminated account inactive in the restricted edit', async () => {
    const { service, dto, tx, current } = setup();
    current.terminatedAt = new Date();
    current.manualIsolated = true;
    await service.updatePppoeAccount('2', { ...dto, manualIsolated: false, isActive: true });
    expect(tx.pppoeAccount.update.mock.calls[0][0].data).toMatchObject({ isActive: false, manualIsolated: true });
    expect(tx.pppoeAccount.update.mock.calls[0][0].data).not.toHaveProperty('expiresAt');
  });
  it('edits a terminated customer without reactivating the subscription and releases the old registration phone', async () => {
    const { service, dto, tx, current, radius } = setup();
    current.terminatedAt = new Date();
    const result = await service.updateAccount('2', { ...dto, phone: '08987654321', isActive: true });
    expect(result?.account).toMatchObject({ phone: '08987654321', isActive: false, terminatedAt: current.terminatedAt.toISOString() });
    expect(tx.psbOrder.updateMany).toHaveBeenCalledWith({ where: { pppoeAccountId: 2n }, data: { phone: '08987654321' } });
    expect(radius.sync).toHaveBeenCalledWith(tx, expect.objectContaining({ terminatedAt: current.terminatedAt, isActive: false }), 'andi');
  });
  it('preserves termination when it starts after the edit form was loaded', async () => {
    const { service, dto, tx } = setup();
    tx.$queryRaw.mockResolvedValue([{ terminated_at: new Date() }] as never);
    await service.updateAccount('2', dto);
    expect(tx.pppoeAccount.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ isActive: false }) }));
  });
  it('still rejects a phone reserved by another registration when editing a terminated customer', async () => {
    const { service, dto, tx, current, prisma } = setup();
    current.terminatedAt = new Date();
    prisma.psbOrder.findFirst.mockResolvedValueOnce({ id: 9n } as never);
    await expect(service.updateAccount('2', dto)).rejects.toThrow('Nomor telepon');
    expect(tx.pppoeAccount.update).not.toHaveBeenCalled();
    expect(tx.psbOrder.updateMany).not.toHaveBeenCalled();
  });
  it('opens manual isolation and clears expiry when unchecked', async () => {
    const { service, dto, tx, current, network } = setup();
    current.manualIsolated = true;
    current.isActive = false;
    await service.updateAccount('2', { ...dto, isActive: false, manualIsolated: false, expiresAt: '2020-01-01' });
    expect(tx.pppoeAccount.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ isActive: true, manualIsolated: false, expiresAt: null }) }));
    expect(network.disconnect).toHaveBeenCalled();
  });
  it('saves the chosen port when editing a customer', async () => {
    const { service, dto, tx } = setup();
    await service.updateAccount('2', { ...dto, odpPort: 2 });
    expect(tx.pppoeAccount.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ odpPort: 2 }) }));
    expect(tx.pppoeAccount.findFirst.mock.calls[0][0].where.id).toEqual({ not: 2n });
  });
  it('rejects a port occupied by another customer before changing the account', async () => {
    const { service, dto, tx } = setup();
    tx.pppoeAccount.findFirst.mockResolvedValue({ id: 9n } as any);
    await expect(service.updateAccount('2', { ...dto, odpPort: 2 })).rejects.toThrow('terpakai');
    expect(tx.pppoeAccount.update).not.toHaveBeenCalled();
  });
  it('uses automatic Sales activation defaults even when an old form sends manual billing fields', async () => {
    const { service, dto, invoice, tx, radius } = setup();
    await service.createAccount({ ...dto, billingDay: 28, expiresAt: '2020-01-01' });
    expect(tx.pppoeAccount.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      subscriptionType: 'POSTPAID', billingDay: 1, discount: 0n, expiresAt: null,
      createdAt: new Date(), updatedAt: new Date(), isActive: true,
    }) }));
    expect(invoice.create).not.toHaveBeenCalled();
    expect(radius.sync).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ subscriptionType: 'POSTPAID', discount: 0n }));
  });
  it('uses the greatest remaining customer number plus one, including after deletion', async () => {
    const { service, dto, tx } = setup();
    // Empty -> 1; [1] -> 2; deleting 1 leaves [2] -> 3;
    // deleting the greatest from [1,2] leaves [1] -> 2; deleting all -> 1.
    for (const [maximum, expected] of [[null, 1n], [1n, 2n], [2n, 3n], [1n, 2n], [null, 1n]] as const) {
      tx.pppoeAccount.aggregate.mockResolvedValue({ _max: { customerNumber: maximum } } as never);
      await service.createAccount(dto);
      expect(tx.pppoeAccount.create).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ customerNumber: expected }) }));
    }
  });
  it('retries a concurrent transaction conflict and recomputes the customer number', async () => {
    const { service, dto, tx, prisma } = setup();
    prisma.$transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('deadlock', { code: 'P2034', clientVersion: '6.12.0' }));
    tx.pppoeAccount.aggregate.mockResolvedValue({ _max: { customerNumber: 2n } } as never);
    await service.createAccount(dto);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.$transaction).toHaveBeenLastCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
    expect(tx.pppoeAccount.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ customerNumber: 3n }) }));
  });
  it('defers postpaid invoices to the next-month scheduler', async () => {
    const { service, dto, invoice } = setup();
    await service.createAccount({ ...dto, subscriptionType: 'POSTPAID' });
    expect(invoice.create).not.toHaveBeenCalled();
  });
  it('does not create a first invoice when none is requested', async () => {
    const { service, dto, invoice } = setup();
    await service.createAccount({ ...dto, firstInvoice: 'none' });
    expect(invoice.create).not.toHaveBeenCalled();
  });
  it('does not invoice postpaid immediately even for a stale full payload', async () => {
    const { service, dto, invoice } = setup();
    await service.createAccount({ ...dto, subscriptionType: 'POSTPAID', firstInvoice: 'full' });
    expect(invoice.create).not.toHaveBeenCalled();
  });
  it('registers without payment fields and leaves the first service invoice to the scheduler', async () => {
    const { service, dto, invoice, tx } = setup();
    const { subscriptionType, billingDay, discount, firstInvoice, ...registration } = dto;
    await service.createAccount(registration);
    expect(tx.pppoeAccount.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      subscriptionType: 'POSTPAID', billingDay: 1, discount: 0n, expiresAt: null,
    }) }));
    expect(invoice.create).not.toHaveBeenCalled();
  });
  it('preserves legacy billing data when editing an existing account', async () => {
    const { service, dto, tx, invoice } = setup();
    await service.updateAccount('2', { ...dto, subscriptionType: 'PREPAID', billingDay: 18, discount: 2500, expiresAt: '2027-01-01' });
    expect(tx.pppoeAccount.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      subscriptionType: 'PREPAID', billingDay: 18, discount: 2500n, expiresAt: new Date('2027-01-01T00:00:00Z'),
    }) }));
    expect(invoice.create).not.toHaveBeenCalled();
  });
  it('disconnects after committing deactivation and allows retrying an inactive account', async () => {
    const { service, dto, network, radius } = setup();
    await service.updateAccount('2', { ...dto, isActive: false });
    expect(radius.sync).toHaveBeenCalled();
    expect(network.disconnect).toHaveBeenCalledWith('andi', 3);
  });
  it('keeps deactivation saved and exposes failed disconnect as a warning', async () => {
    const { service, dto, network, tx } = setup();
    network.disconnect.mockResolvedValue({ completed: 0, warnings: ['NAS tidak terjangkau'] });
    const response = await service.updateAccount('2', { ...dto, isActive: false });
    expect(tx.pppoeAccount.update).toHaveBeenCalled();
    expect(response).toMatchObject({ warnings: ['NAS tidak terjangkau'] });
  });
  it('reauthenticates after committing reactivation so the session reloads the internet profile and rate', async () => {
    const { service, dto, network, radius, current } = setup();
    current.isActive = false;
    await service.updateAccount('2', { ...dto, isActive: true });
    expect(radius.sync).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ isActive: true }), 'andi');
    expect(network.disconnect).toHaveBeenCalledWith('andi', 3);
  });
  it('keeps reactivation saved and reports a failed disconnect without claiming the session was updated', async () => {
    const { service, dto, network, tx, current } = setup();
    current.isActive = false;
    network.disconnect.mockResolvedValue({ completed: 0, warnings: ['NAS tidak terjangkau'] });
    const response = await service.updateAccount('2', { ...dto, isActive: true });
    expect(tx.pppoeAccount.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ isActive: true }) }));
    expect(response).toMatchObject({ warnings: ['NAS tidak terjangkau'] });
  });
  it('does not disconnect an isolated session when reactivation fails before commit', async () => {
    const { service, dto, network, radius, current } = setup();
    current.isActive = false;
    radius.sync.mockRejectedValue(new Error('SQL unavailable'));
    await expect(service.updateAccount('2', { ...dto, isActive: true })).rejects.toThrow('SQL unavailable');
    expect(network.disconnect).not.toHaveBeenCalled();
  });
  it('does not create duplicate invoices on edits', async () => {
    const { service, dto, invoice, network } = setup();
    await service.updateAccount('2', dto);
    expect(invoice.create).not.toHaveBeenCalled();
    expect(network.disconnect).not.toHaveBeenCalled();
  });
  it('reauthenticates after changing the customer package', async () => {
    const { service, dto, network, radius } = setup();
    await service.updateAccount('2', { ...dto, pppoePackageId: '9' });
    expect(radius.sync).toHaveBeenCalled();
    expect(network.disconnect).toHaveBeenCalledWith('andi', 3);
  });
  it('disconnects the old NAS after moving a customer to another router', async () => {
    const { service, dto, network } = setup();
    await service.updateAccount('2', { ...dto, routerNasId: '4' });
    expect(network.disconnect).toHaveBeenCalledWith('andi', 3);
  });
  it.each(['phone', 'idCardNumber', 'idCardPhoto', 'address'] as const)('rejects creating a customer with blank %s', async field => {
    const { service, dto, tx } = setup();
    await expect(service.createAccount({ ...dto, [field]: '  ' })).rejects.toThrow('Seluruh data pelanggan');
    expect(tx.pppoeAccount.create).not.toHaveBeenCalled();
  });
  it('requires a real ODP on create and edit', async () => {
    const { service, dto, prisma, tx } = setup();
    await expect(service.createAccount({ ...dto, odp: '' })).rejects.toThrow('ODC / ODP wajib');
    prisma.mainCore.findFirst.mockResolvedValue(null as never);
    await expect(service.updateAccount('2', dto)).rejects.toThrow('ODC / ODP tidak ditemukan');
    expect(tx.pppoeAccount.update).not.toHaveBeenCalled();
  });
  it('accepts ODC or ODP sources and includes the customer name in the success message', async () => {
    const { service, dto, prisma } = setup();
    const result = await service.createAccount({ ...dto, customerName: 'Wisnu Suro Pamungkas' });
    expect(result?.message).toBe('Akun PPPoE pelanggan Wisnu Suro Pamungkas berhasil ditambahkan.');
    expect(prisma.mainCore.findFirst).toHaveBeenCalledWith({ where: { id: 4n, tipeTitik: { in: ['odc', 'odp'] } }, select: { id: true } });
  });
});
