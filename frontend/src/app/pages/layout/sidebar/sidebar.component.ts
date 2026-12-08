import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, inject, model, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import {
  LucideBellRing,
  LucideBot,
  LucideActivity,
  LucideFileText,
  LucideKeyRound,
  LucideTags,
  LucideContactRound,
  LucideWorkflow,
  LucideBadgeDollarSign,
  LucideHardHat,
  LucideArrowLeftRight,
  LucideBanknote,
  LucideCable,
  LucideCalculator,
  LucideCalendarClock,
  LucideHandCoins,
  LucideLandmark,
  LucideReceiptText,
  LucideRoute,
  LucideServer,
  LucideSplit,
  LucideTrendingUp,
  LucideUserPlus,
  LucideUserRoundX,
  LucideWallet,
  LucideWrench,
  LucideChevronDown,
  LucideLayoutDashboard,
  LucideLogOut,
  LucideNetwork,
  LucideRouter,
  LucideSettings,
  LucideUsers,
  LucideX,
  LucideMessageCircle,
  LucideMapPin,
  LucideEye,
  LucideEyeOff,
} from '@lucide/angular';
import { AuthService } from '../../../core/services/auth.service';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { ToastComponent } from '../../../shared/components/toast/toast.component';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    LucideBellRing,
    LucideBot,
    LucideActivity,
    LucideFileText,
    LucideKeyRound,
    LucideTags,
    LucideHardHat,
    LucideBadgeDollarSign,
    LucideWorkflow,
    LucideContactRound,
    LucideArrowLeftRight,
    LucideBanknote,
    LucideCable,
    LucideCalculator,
    LucideCalendarClock,
    LucideHandCoins,
    LucideLandmark,
    LucideReceiptText,
    LucideRoute,
    LucideServer,
    LucideSplit,
    LucideTrendingUp,
    LucideUserPlus,
    LucideUserRoundX,
    LucideWallet,
    LucideWrench,
    FormsModule,
    RouterLink,
    RouterLinkActive,
    LucideChevronDown,
    LucideLayoutDashboard,
    LucideLogOut,
    LucideNetwork,
    LucideRouter,
    LucideSettings,
    LucideUsers,
    LucideX,
    LucideMessageCircle,
    LucideMapPin,
    LucideEye,
    LucideEyeOff,
    ModalComponent,
    ToastComponent,
  ],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent implements OnInit {
  readonly auth = inject(AuthService);
  private router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  // Sidebar state
  mobile = model(false);
  routerOpen = signal(false);
  pppoeOpen = signal(false);
  monitoringOpen = signal(false);
  botWaOpen = signal(false);
  profileOpen = signal(false);
  savingProfile = signal(false);
  changePassword = signal(false);
  showNewPassword = signal(false);
  showConfirmPassword = signal(false);
  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  profileForm = { name: '', phone: '', photo: '', password: '', passwordConfirm: '' };

  // Navigation links
  readonly coreLinks = [
    ['Telusuri Jalur', '/dashboard/mainCore/traceJalur'],
    ['Server', '/dashboard/mainCore/server'],
    ['Rasio', '/dashboard/mainCore/rasio'],
    ['ODC', '/dashboard/mainCore/odc'],
    ['ODP', '/dashboard/mainCore/odp'],
  ];
  readonly routerLinks = [
    ['Klien VPN', '/dashboard/router/vpn-client'],
    ['Router / NAS', '/dashboard/router/routers'],
  ];
  readonly pppoeLinks = [
    ['Data Pelanggan', '/dashboard/pppoe/data-pelanggan'],
    ['Harga Paket', '/dashboard/pppoe/harga-paket'],
  ];
  readonly botWaLinks = [
    ['Login Bot Wa', '/dashboard/bot-whatsapp/status'],
    ['Template Pesan', '/dashboard/bot-whatsapp/template'],
    ['Log Notifikasi', '/dashboard/bot-whatsapp/logs']
  ];
  readonly financeSummaryPath = '/dashboard/finance/ringkasan';
  readonly financeLinks = [
    ['Tagihan', '/dashboard/finance/tagihan'],
    ['Transaksi', '/dashboard/finance/transaksi'],
    ['Setoran Kolektor', '/dashboard/finance/setoran'],
    ['Gaji', '/dashboard/finance/gaji'],
  ];

  readonly roleGroups = [
    { role: 'finance', label: 'Finance', links: [...this.financeLinks] },
    { role: 'sales', label: 'Sales', links: [['Registrasi', '/dashboard/registrasi-pelanggan']] },
    { role: 'kolektor', label: 'Kolektor', links: [['Tagihan', '/dashboard/kolektor/tagihan'], ['Titipan', '/dashboard/kolektor/titipan']] },
    { role: 'teknisi', label: 'Teknisi', links: [['Pasang Baru', '/dashboard/pasang-baru'], ['Berhenti Langganan', '/dashboard/teknisi/berhenti-langganan'], ['Data Pelanggan', '/dashboard/teknisi/data-pelanggan'], ...this.coreLinks, ['Kalkulator Redaman', '/dashboard/tools/kalkulator-redaman']] },
  ];
  primaryLinks(): string[][] {
    return [['Dashboard', '/dashboard'], ...(this.roleGroups.find(group => group.role === this.auth.user()?.role)?.links ?? [])];
  }

  private roleMenuState = signal<Record<string, boolean>>({});
  roleGroupOpen(role: string): boolean {
    return this.roleMenuState()[role] ?? (this.auth.activeRole() === role || (role === 'kolektor' && this.router.url.startsWith('/dashboard/area')));
  }
  toggleRoleGroup(role: string): void {
    const open = this.roleGroupOpen(role);
    this.roleMenuState.update(state => ({ ...state, [role]: !open }));
  }

  ngOnInit(): void {
    this.openActiveMenu(this.router.url);
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event instanceof NavigationEnd) this.openActiveMenu(event.urlAfterRedirects);
    });
  }

  private openActiveMenu(url: string): void {
    const path = url.split(/[?#]/)[0];
    if (path.startsWith('/dashboard/router/')) this.routerOpen.set(true);
    if (path.startsWith('/dashboard/pppoe/')) this.pppoeOpen.set(true);
    if (path.startsWith('/dashboard/monitoring/')) this.monitoringOpen.set(true);
    if (path.startsWith('/dashboard/bot-whatsapp/')) this.botWaOpen.set(true);
    for (const group of this.roleGroups) {
      if (group.links.some(link => link[1] === path)
        || (group.role === 'finance' && path === this.financeSummaryPath)
        || (group.role === 'kolektor' && path === '/dashboard/area')) {
        this.roleMenuState.update(state => ({ ...state, [group.role]: true }));
      }
    }
  }

  openProfile(): void {
    const user = this.auth.user();
    if (!user) return;
    this.profileForm = {
      name: user.name,
      phone: user.phone ?? '',
      photo: user.photo ?? '',
      password: '',
      passwordConfirm: '',
    };
    this.changePassword.set(false);
    this.profileOpen.set(true);
    if (this.auth.profilePhotoError()) void this.auth.loadProfilePhoto();
  }

  profilePhotoPreview(): string {
    if (!this.profileForm.photo) return '';
    return this.profileForm.photo.startsWith('data:image/') ? this.profileForm.photo : this.auth.profilePhotoUrl();
  }

  profilePhotoPreviewFailed(): void {
    if (this.profileForm.photo.startsWith('data:image/')) {
      this.profileForm = { ...this.profileForm, photo: this.auth.user()?.photo ?? '' };
      this.toast.set({ message: 'Foto tidak dapat dibaca. Pilih gambar lain.', type: 'error' });
    } else {
      this.auth.profilePhotoFailed();
    }
  }

  chooseProfilePhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.match(/^image\/(jpeg|png|webp)$/)) {
      this.toast.set({ message: 'Foto wajib JPG, PNG, atau WebP.', type: 'error' });
      input.value = '';
      return;
    }
    if (file.size > 2_000_000) {
      this.toast.set({ message: 'Foto maksimal 2 MB.', type: 'error' });
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.profileForm = { ...this.profileForm, photo: String(reader.result || '') };
    };
    reader.readAsDataURL(file);
  }

  clearProfilePhoto(): void {
    this.profileForm = { ...this.profileForm, photo: '' };
  }

  openPasswordForm(): void {
    this.profileForm = { ...this.profileForm, password: '', passwordConfirm: '' };
    this.showNewPassword.set(false);
    this.showConfirmPassword.set(false);
    this.changePassword.set(true);
  }

  closePasswordForm(): void {
    this.profileForm = { ...this.profileForm, password: '', passwordConfirm: '' };
    this.showNewPassword.set(false);
    this.showConfirmPassword.set(false);
    this.changePassword.set(false);
  }

  async saveProfile(): Promise<void> {
    if (this.savingProfile()) return;
    if (!this.profileForm.name.trim()) {
      this.toast.set({ message: 'Nama wajib diisi.', type: 'error' });
      return;
    }
    this.savingProfile.set(true);
    try {
      const message = await this.auth.updateProfile({
        name: this.profileForm.name.trim(),
        phone: this.profileForm.phone.trim(),
        photo: this.profileForm.photo,
      });
      this.profileOpen.set(false);
      this.toast.set({ message, type: 'success' });
    } catch (error: any) {
      this.toast.set({ message: error.message || 'Pengaturan akun gagal disimpan.', type: 'error' });
    } finally {
      this.savingProfile.set(false);
    }
  }

  async savePassword(): Promise<void> {
    if (this.savingProfile()) return;
    if (this.profileForm.password.length < 6) {
      this.toast.set({ message: 'Password baru minimal 6 karakter.', type: 'error' });
      return;
    }
    if (this.profileForm.password !== this.profileForm.passwordConfirm) {
      this.toast.set({ message: 'Konfirmasi password tidak sama.', type: 'error' });
      return;
    }
    this.savingProfile.set(true);
    try {
      const message = await this.auth.updateProfile({
        name: this.profileForm.name.trim(),
        phone: this.profileForm.phone.trim(),
        photo: this.profileForm.photo,
        password: this.profileForm.password,
      });
      this.profileForm = { ...this.profileForm, password: '', passwordConfirm: '' };
      this.showNewPassword.set(false);
      this.showConfirmPassword.set(false);
      this.changePassword.set(false);
      this.toast.set({ message, type: 'success' });
    } catch (error: any) {
      this.toast.set({ message: error.message || 'Password gagal disimpan.', type: 'error' });
    } finally {
      this.savingProfile.set(false);
    }
  }

  roleLabel(role?: string): string {
    switch (role) {
      case 'admin':
        return 'Admin';
      case 'teknisi':
        return 'Teknisi';
      case 'finance':
        return 'Finance';
      case 'sales':
        return 'Sales';
      case 'kolektor':
        return 'Kolektor';
      default:
        return role || '';
    }
  }
}
