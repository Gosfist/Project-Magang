import { describe, expect, it, vi } from 'vitest';
import { MainCoreService } from './main-core.service.js';

function setup() {
  const nodes = [
    { id: 10n, parentId: null, tipeTitik: 'server', children: [], redamanIn: null, spesifikasi: null },
    { id: 1n, parentId: 10n, tipeTitik: 'odc', children: [], redamanIn: null, spesifikasi: { jenis_splitter: '1:8' } },
    { id: 2n, parentId: 1n, parentPortOut: 8, tipeTitik: 'odp', children: [], redamanIn: null, spesifikasi: { jenis_splitter: '1:2' } },
  ];
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    mainCore: {
      findFirst: vi.fn(async ({ where }: any) => where.parentId ? nodes.find(n => n.parentId === where.parentId && (typeof where.parentPortOut === 'object' ? (n.parentPortOut ?? 0) > where.parentPortOut.gt : n.parentPortOut === where.parentPortOut)) ?? null : nodes.find(n => n.id === where.id) ?? null),
      findMany: vi.fn(async () => nodes),
      update: vi.fn(async ({ data }: any) => ({ ...nodes[1], ...data })),
    },
    pppoeAccount: { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
  };
  const network = { accountPresence: vi.fn().mockResolvedValue({ states: new Map([['online', true], ['offline', false]]), uptimes: new Map([['online', '3700s']]) }) };
  return { service: new MainCoreService({ ...db, $transaction: (fn: any) => fn(db) } as any, network as any), db, nodes };
}

describe('Topology audit regressions', () => {
  it('reads only session fields for requested customer IDs and excludes stopped subscriptions', async () => {
    const { service, db } = setup();
    db.pppoeAccount.findMany.mockResolvedValue([{ id: 11n, username: 'online', routerNasId: 1 }]);
    await expect(service.traceSessions('11,11,12')).resolves.toEqual({ data: [{ id: '11', online: true, uptime: '3700s' }] });
    expect(db.pppoeAccount.findMany).toHaveBeenCalledWith({
      where: { id: { in: [11n, 12n] }, terminatedAt: null, terminations: { none: { status: { in: ['PENDING', 'COMPLETED'] } } } },
      select: { id: true, username: true, routerNasId: true },
    });
    await expect(service.traceSessions('11,x')).rejects.toThrow('ID pelanggan');
  });
  it('includes customers at the selected point and downstream only, with service status and session uptime', async () => {
    const { service, db, nodes } = setup();
    nodes.push({ ...nodes[2], id: 3n, parentId: 10n });
    const active = { id: 11n, odp: '1', customerNumber: 4n, customerName: 'Pelanggan ODC', username: 'online',
      routerNasId: 1, manualIsolated: false, isActive: true, expiresAt: null, package: { isActive: true }, paymentPromises: [] };
    const customers = [
      active,
      { ...active, id: 12n, odp: '2', customerNumber: 5n, customerName: 'Pelanggan ODP', username: 'offline', manualIsolated: true },
      { ...active, id: 13n, odp: '3', customerNumber: 6n, customerName: 'Pelanggan cabang lain' },
    ];
    db.pppoeAccount.findMany.mockImplementation(async ({ where }) => customers.filter(customer => where.odp.in.includes(customer.odp)));
    const result = await service.trace('odc', '1');
    expect(db.pppoeAccount.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { odp: { in: ['1', '2'] }, terminatedAt: null, terminations: { none: { status: { in: ['PENDING', 'COMPLETED'] } } } },
    }));
    expect(result.customers).toEqual([
      { id: '11', customerNumber: '000004', customerName: 'Pelanggan ODC', status: 'Aktif', online: true, uptime: '3700s' },
      { id: '12', customerNumber: '000005', customerName: 'Pelanggan ODP', status: 'Isolir', online: false, uptime: null },
    ]);
    expect((await service.trace('odp', '2')).customers.map(row => row.customerNumber)).toEqual(['000005']);
    expect((await service.trace('server', '10')).customers.map(row => row.customerNumber)).toEqual(['000004', '000005', '000006']);
  });
  it('rejects moving a node below its own descendant', async () => {
    const { service, db } = setup();
    await expect(service.update('odc', '1', { namaTitik: 'ODC', parentId: '2', parentPortOut: 1, alamat: 'Alamat', spesifikasi: { jenis_splitter: '1:8' } })).rejects.toThrow(/siklus|turunan/);
    expect(db.mainCore.update).not.toHaveBeenCalled();
  });
  it('rejects shrinking a splitter while a child occupies a removed output', async () => {
    const { service, db } = setup();
    await expect(service.update('odc', '1', { namaTitik: 'ODC', parentId: '10', alamat: 'Alamat', spesifikasi: { jenis_splitter: '1:2' } })).rejects.toThrow(/port|Port/);
    expect(db.mainCore.update).not.toHaveBeenCalled();
  });
});
