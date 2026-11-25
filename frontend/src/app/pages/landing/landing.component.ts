import { Component, HostListener, inject, OnInit, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/services/api.service';
import { PublicPackage } from '../../shared/models/types';
import { LucideWallet, LucideHeadset, LucideWifi, LucidePhone, LucideMail } from '@lucide/angular';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [LucideWallet, LucideHeadset, LucideWifi, LucidePhone, LucideMail],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
})
export class LandingComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly document = inject(DOCUMENT);
  private readonly untilDestroyed = takeUntilDestroyed<{ data: PublicPackage[] }>();
  readonly packages = signal<PublicPackage[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly mobileMenuOpen = signal(false);
  readonly headerScrolled = signal(false);
  readonly currentYear = new Date().getFullYear();
  readonly whatsappUrl = 'https://wa.me/6283110361634';
  readonly navLinks = [
    ['Beranda', 'beranda'],
    ['Tentang Kami', 'tentang-kami'],
    ['Layanan', 'layanan'],
  ];
  readonly benefits = [
    ['Harga Flat', 'Biaya bulanan tetap dengan harga terjangkau, sehingga pengeluaran internet lebih mudah direncanakan.'],
    ['Layanan 24 Jam', 'Tim kami siap membantu selama 24 jam untuk menjawab pertanyaan dan menangani kendala koneksi Anda.'],
    ['Internet Stabil', 'Koneksi fiber optik dengan kecepatan stabil untuk bekerja, belajar, menonton, dan aktivitas digital sehari-hari.'],
  ];
  ngOnInit(): void {
    this.onWindowScroll();
    this.loadPackages();
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    this.headerScrolled.set((this.document.defaultView?.scrollY ?? 0) > 24);
  }

  loadPackages(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.api.get<{ data: PublicPackage[] }>('/public/packages').pipe(this.untilDestroyed).subscribe({
      next: response => {
        this.packages.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  formatPrice(price: number): string {
    return price.toLocaleString('id-ID');
  }
}
