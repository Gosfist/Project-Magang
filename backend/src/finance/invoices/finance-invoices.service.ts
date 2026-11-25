import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import { pageMeta, serialize } from '../../common/serialize.js';
import { customerSearch } from '../../common/customer-search.js';

@Injectable()
export class FinanceInvoicesService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async unpaidInvoices(search = '', outsideAreaCollectorId = '') {
    const where: Prisma.InvoiceWhereInput = {
      pppoeAccountId: { not: null },
      status: { in: ['PENDING', 'OVERDUE'] },
      deposits: {
        none: {
          status: { in: ['PENDING', 'ACCEPTED'] },
        },
      },
    };

    if (outsideAreaCollectorId) {
      where.account = { is: { area: { is: { collectors: { none: { userId: BigInt(outsideAreaCollectorId) } } } } } };
    }

    const customerNumber = search.trim();
    if (!customerNumber) return { data: [] };
    where.AND = [{ account: customerSearch(customerNumber) }];

    const data = await this.prisma.invoice.findMany({
      where,
      include: {
        account: {
          select: {
            id: true,
            customerNumber: true,
            customerName: true,
            phone: true,
            username: true,
            area: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { id: 'desc' },
      take: 25,
    });

    let emptyMessage = '';
    if (!data.length) {
      const account = await this.prisma.pppoeAccount.findFirst({
        where: {
          ...customerSearch(customerNumber),
          ...(outsideAreaCollectorId ? { area: { is: { collectors: { none: { userId: BigInt(outsideAreaCollectorId) } } } } } : {}),
        },
        select: { customerNumber: true, customerName: true, invoices: { where: { status: { in: ['PENDING', 'OVERDUE'] } }, select: { id: true } } },
      });
      const number = account?.customerNumber.toString().padStart(6, '0') ?? (/^\d{1,18}$/.test(customerNumber) ? BigInt(customerNumber).toString().padStart(6, '0') : '');
      emptyMessage = account
        ? `No Id pelanggan ${number} An ${account.customerName} ${account.invoices.length ? 'memiliki setoran yang sedang menunggu Finance.' : 'tidak ada tagihan / sudah lunas.'}`
        : `Pelanggan ${number || customerNumber} tidak ditemukan pada daftar pelanggan yang dapat dicatat di sini.`;
    }
    return serialize({
      emptyMessage,
      data: data.map((inv) => ({
        ...inv,
        amount: Number(inv.amount),
        baseAmount: Number(inv.baseAmount),
        discount: Number(inv.discount),
      })),
    });
  }

  async invoiceOverview(search = '', status = '', page = 1) {
    const perPage = 10;
    const query = search.trim();
    const customerNumber = /^\d{1,18}$/.test(query)
      ? Prisma.sql`OR a.customer_number = ${BigInt(query)}`
      : Prisma.empty;
    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];
    if (query) conditions.push(Prisma.sql`(a.customer_name LIKE ${`%${query}%`} ${customerNumber})`);

    // Match the latest non-cancelled invoice, even if an older invoice has the requested status.
    const latestStatus = Prisma.sql`(
      SELECT i.status FROM invoices i
      WHERE i.pppoe_account_id = a.id AND i.status <> 'CANCELLED'
      ORDER BY i.due_date DESC, i.id DESC LIMIT 1
    )`;
    if (status === 'ISOLATED') conditions.push(Prisma.sql`a.is_active = FALSE`);
    else if (status === 'NO_INVOICE') conditions.push(Prisma.sql`${latestStatus} IS NULL`);
    else if (status) conditions.push(Prisma.sql`${latestStatus} = ${status}`);
    const matching = Prisma.sql`FROM daftar_pelanggan a WHERE ${Prisma.join(conditions, ' AND ')}`;

    const { accounts, meta } = await this.prisma.$transaction(async tx => {
      const [{ total }] = await tx.$queryRaw<{ total: bigint }[]>`SELECT COUNT(*) AS total ${matching}`;
      const currentPage = Math.max(1, Math.min(page, Math.ceil(Number(total) / perPage)));
      const offset = (currentPage - 1) * perPage;
      const ids = await tx.$queryRaw<{ id: bigint }[]>`
        SELECT a.id ${matching} ORDER BY a.customer_name ASC, a.id ASC LIMIT ${perPage} OFFSET ${offset}
      `;
      const accounts = await tx.pppoeAccount.findMany({
        where: { id: { in: ids.map(row => row.id) } },
        include: {
          area: {
            select: {
              id: true,
              name: true,
              collectors: { select: { user: { select: { id: true, name: true } } } },
            },
          },
          package: { select: { name: true } },
          invoices: {
            where: { status: { not: 'CANCELLED' } },
            orderBy: [{ dueDate: 'desc' }, { id: 'desc' }],
            take: 1,
            select: {
              id: true, invoiceNumber: true, amount: true, dueDate: true, status: true, paidAt: true,
              deposits: {
                where: { status: 'ACCEPTED', acceptedAt: { not: null } },
                orderBy: [{ acceptedAt: 'desc' }, { id: 'desc' }],
                take: 1,
                select: { acceptedAt: true },
              },
            },
          },
        },
        orderBy: [{ customerName: 'asc' }, { id: 'asc' }],
      });
      return { accounts, meta: pageMeta(currentPage, perPage, Number(total)) };
    });

    const data = accounts.map((account) => {
      const invoice = account.invoices[0] ?? null;
      return {
        id: account.id,
        customerNumber: account.customerNumber,
        customerName: account.customerName,
        username: account.username,
        phone: account.phone,
        isActive: account.isActive,
        packageName: account.package.name,
        area: account.area ? { id: account.area.id, name: account.area.name } : null,
        collectors: account.area?.collectors.map((item) => ({ id: item.user.id, name: item.user.name })) ?? [],
        invoice: invoice ? {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          amount: Number(invoice.amount),
          dueDate: invoice.dueDate,
          status: invoice.status,
          paidAt: invoice.paidAt,
          acceptedAt: invoice.deposits[0]?.acceptedAt ?? null,
        } : null,
      };
    });

    return serialize({ data, meta });
  }
}
