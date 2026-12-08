import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { LucideArrowRight, LucideGitBranch, LucideSearch } from '@lucide/angular';
import { ApiService } from '../../../../core/services/api.service';
import { ToastComponent } from '../../../../shared/components/toast/toast.component';
import { MainCoreNode } from '../../../../shared/models/types';
import { catchError, EMPTY, exhaustMap, forkJoin, fromEvent, interval, merge, of, tap } from 'rxjs';

type TraceOption = { id: string; namaTitik: string; tipeTitik: string };
type TraceCustomer = { id: string; customerNumber: string; customerName: string; status: 'Aktif' | 'Isolir'; online: boolean | null; uptime: string | null };
type TraceSession = Pick<TraceCustomer, 'id' | 'online' | 'uptime'>;
type TraceResult = {
  selectedNode: MainCoreNode;
  paths: MainCoreNode[][];
  traceNodeCount: number;
  customers?: TraceCustomer[];
};

@Component({
  host: { class: 'workspace-page' },
  selector: 'app-trace-jalur',
  standalone: true,
  imports: [FormsModule, LucideArrowRight, LucideGitBranch, LucideSearch, ToastComponent],
  templateUrl: './trace-jalur.component.html',
})
export class TraceJalurComponent implements OnInit {
  private api = inject(ApiService);
  private destroyRef = inject(DestroyRef);
  private request = 0;
  private uptimeClock = signal(Date.now());
  private uptimeFetchedAt = Date.now();

  options = signal<TraceOption[]>([]);
  category = '';
  search = '';
  nodeId = '';
  result = signal<TraceResult | null>(null);
  loading = signal(false);
  toast = signal<{ message: string; type: 'error' } | null>(null);

  filteredOptions() {
    const query = this.search.trim().toLowerCase();
    return this.options().filter(
      (node) => node.tipeTitik === this.category && node.namaTitik.toLowerCase().includes(query)
    );
  }

  ngOnInit(): void {
    this.api.get<{ data: TraceOption[] }>('/main-core/options').pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => this.options.set(response.data),
      error: (error) => this.toast.set({ message: error.message, type: 'error' }),
    });
    interval(1000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.uptimeClock.set(Date.now()));
    merge(interval(5000), fromEvent(document, 'visibilitychange')).pipe(
      exhaustMap(() => this.refreshSessions()),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  private refreshSessions() {
    const result = this.result();
    if (document.hidden || !result?.customers?.length) return EMPTY;
    const customers = result.customers;
    const requests = [];
    for (let start = 0; start < customers.length; start += 200) {
      const ids = customers.slice(start, start + 200).map(customer => customer.id).join(',');
      requests.push(this.api.get<{ data: TraceSession[] }>('/main-core/trace/sessions?ids=' + ids).pipe(
        catchError(() => of({ data: [] as TraceSession[] })),
      ));
    }
    return forkJoin(requests).pipe(tap(responses => {
      if (this.result() !== result) return;
      const sessions = new Map(responses.flatMap(response => response.data.map(session => [session.id, session] as const)));
      this.resetUptimeClock();
      this.result.set({ ...result, customers: customers.map(customer => ({
        ...customer, online: sessions.get(customer.id)?.online ?? null, uptime: sessions.get(customer.id)?.uptime ?? null,
      })) });
    }));
  }

  private resetUptimeClock(): void {
    this.uptimeFetchedAt = Date.now();
    this.uptimeClock.set(this.uptimeFetchedAt);
  }

  onCategoryChange(): void {
    this.search = '';
    this.nodeId = '';
    this.clearResult();
  }

  onSearchChange(): void {
    this.clearResult();
    const selected = this.options().find(
      (node) => node.tipeTitik === this.category && node.namaTitik === this.search
    );
    this.nodeId = selected?.id ?? '';
  }

  uptimeDisplay(uptime: string | null): string {
    if (!uptime) return '—';
    const seconds = Number(uptime.slice(0, -1)) + Math.max(0, Math.floor((this.uptimeClock() - this.uptimeFetchedAt) / 1000));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds % 3600 / 60);
    return [hours ? `${hours}j` : '', minutes ? `${minutes}m` : '', `${seconds % 60}d`].filter(Boolean).join(' ');
  }

  private clearResult(): void {
    this.request++;
    this.loading.set(false);
    this.result.set(null);
  }

  submit(): void {
    if (!this.nodeId) {
      this.toast.set({ message: 'Pilih nama dari daftar yang tersedia.', type: 'error' });
      return;
    }

    const request = ++this.request;
    this.loading.set(true);
    this.result.set(null);
    this.toast.set(null);
    this.api
      .get<TraceResult>(`/main-core/trace?category=${this.category}&nodeId=${this.nodeId}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (request !== this.request) return;
          this.resetUptimeClock();
          this.result.set(response);
          this.loading.set(false);
        },
        error: (error) => {
          if (request !== this.request) return;
          this.loading.set(false);
          this.toast.set({ message: error.message, type: 'error' });
        },
      });
  }
}
