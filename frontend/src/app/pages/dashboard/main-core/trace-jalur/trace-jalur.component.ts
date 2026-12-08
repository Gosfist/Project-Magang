import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideArrowRight, LucideGitBranch, LucideSearch } from '@lucide/angular';
import { ApiService } from '../../../../core/services/api.service';
import { ToastComponent } from '../../../../shared/components/toast/toast.component';
import { MainCoreNode } from '../../../../shared/models/types';

type TraceOption = { id: string; namaTitik: string; tipeTitik: string };
type TraceCustomer = { id: string; customerNumber: string; customerName: string; status: 'Aktif' | 'Isolir'; online: boolean | null; uptime: string | null };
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
  private request = 0;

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
    this.api.get<{ data: TraceOption[] }>('/main-core/options').subscribe({
      next: (response) => this.options.set(response.data),
      error: (error) => this.toast.set({ message: error.message, type: 'error' }),
    });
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
    const seconds = Number(uptime.slice(0, -1));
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
      .subscribe({
        next: (response) => {
          if (request !== this.request) return;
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
