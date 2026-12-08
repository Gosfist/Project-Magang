import { Component, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin, finalize } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { latestRequest } from '../../../core/services/latest-request';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { AttendanceDay, AttendancePolicy, AttendanceRow, PayrollReport, PayrollRow } from '../../../shared/models/payroll';
type TodayAttendance = { today: string; serverNow: string; policy: AttendancePolicy; attendance: AttendanceRow | null; leave: {note: string} | null; canCheckIn: boolean; canCheckOut: boolean };
@Component({
  selector: 'app-technician-attendance', standalone: true,
  imports: [FormsModule, ModalComponent],
  template: `
    <section class="card p-5 space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3"><div><h2 class="text-lg font-semibold">Absensi Hari Ini</h2><p class="text-sm text-slate-500">{{ today()?.today || 'Memuat...' }} / Waktu Indonesia Barat</p></div><button class="btn-secondary" type="button" (click)="load()" [disabled]="busy()">Muat Ulang</button></div>
      @if (error()) {<p role="alert" class="text-sm text-red-600">{{ error() }}</p>}
      @if (message()) {<p role="status" class="text-sm text-emerald-700">{{ message() }}</p>}
      @if (today(); as data) {
        <p class="text-sm text-slate-500">Masuk mulai {{ data.policy.checkInStart }} / Batas tepat waktu {{ data.policy.lateAfter }} / Pulang {{ data.policy.checkOutTime }} / Checkout otomatis {{ data.policy.autoCheckoutTime }}</p>
        <div class="grid gap-4 sm:grid-cols-2"><div class="rounded-lg bg-slate-50 p-4"><p class="text-sm text-slate-500">Absen masuk</p><p class="text-xl font-semibold">{{ time(data.attendance?.checkIn) }}</p>@if (data.attendance?.isLate) {<p class="text-sm text-amber-700">Terlambat</p>}</div><div class="rounded-lg bg-slate-50 p-4"><p class="text-sm text-slate-500">Absen pulang</p><p class="text-xl font-semibold">{{ time(data.attendance?.checkOut) }}</p>@if (data.attendance?.checkoutSource === 'AUTO') {<p class="text-sm text-slate-500">Dicatat otomatis oleh server</p>}</div></div>
        @if (data.leave) {<p class="text-sm text-slate-600">Hari ini dicatat libur oleh Finance. {{ data.leave.note }}</p>}
        <div class="flex flex-wrap gap-3">
          <button class="btn-primary" type="button" [disabled]="busy() || !data.canCheckIn" (click)="submit('check-in')">Absen Masuk</button>
          <button class="btn-secondary" type="button" [disabled]="busy() || !data.canCheckOut" (click)="submit('check-out')">Absen Pulang</button>
          <button class="btn-secondary" type="button" (click)="openRecap(data.today)">Rekap Absensi</button>
        </div>
        <p class="text-xs text-slate-500">Tidak bisa absen sebelum jam masuk. Absen pulang boleh lebih awal; potongan mengikuti pengaturan gaji Finance.</p>
      }
      @if (salary(); as row) {
        <div class="border-t border-slate-200 pt-4 space-y-1">
          <h3 class="font-semibold">Rincian Gaji Bulan Ini</h3>
          <p class="text-sm">Gaji pokok {{ money(row.base) }} / Potongan {{ money(row.deduction) }}</p>
          <p class="text-sm text-slate-500">{{ row.presentDays }} hari masuk / {{ row.leaveDays }} hari libur / Jatah libur {{ row.profile?.maxLeave ?? 0 }} hari</p>
          <p class="font-semibold">Total Gaji {{ money(row.netWage + row.salesSalary) }}</p>
          <p class="text-sm">PSB (tunai) {{ money(row.psbBonus) }}</p>
        </div>
      }
    </section>
    <app-modal [open]="recapOpen()" title="Rekap Absensi" (closeModal)="recapOpen.set(false)">
      @if (recapOpen()) {
        <div class="space-y-4">
          <div>
            <label class="label" for="technician-recap-month">Bulan dan tahun</label>
            <input id="technician-recap-month" class="input" type="month" min="2000-01" max="2099-12"
              [ngModel]="recapMonth" (ngModelChange)="loadRecap($event)" />
          </div>
          @if (recapLoading()) {
            <p role="status" class="text-sm text-slate-600">Memuat rekap absensi...</p>
          } @else if (recapError()) {
            <p role="alert" class="text-sm text-red-700">{{ recapError() }}</p>
            <button type="button" class="btn-secondary" (click)="loadRecap(recapMonth)">Coba lagi</button>
          } @else if (recap(); as row) {
            <p class="text-sm">{{ row.presentDays }} hari masuk / {{ row.leaveDays }} hari libur / Jatah libur {{ row.profile?.maxLeave ?? 0 }} hari</p>
            @if (row.calendar?.[0]; as firstDay) {
              <div class="grid grid-cols-7 gap-1 text-center sm:gap-2">
                @for (weekday of weekdays; track weekday) {
                  <span class="py-1 text-xs font-medium text-slate-600">{{ weekday }}</span>
                }
                @for (weekday of calendarOffset(firstDay.date); track weekday) {
                  <span aria-hidden="true"></span>
                }
                @for (day of row.calendar; track day.date) {
                  <div class="rounded py-2 text-sm"
                    [class]="day.status === 'PRESENT' ? 'bg-emerald-100 text-emerald-900' : day.status === 'LEAVE' ? 'bg-red-100 text-red-900' : 'bg-slate-100 text-slate-700'">
                    <span aria-hidden="true">{{ day.date.slice(-2) }}</span>
                    <span class="sr-only">{{ day.date }} {{ attendanceLabels[day.status] }}</span>
                  </div>
                }
              </div>
              <p class="flex flex-wrap gap-3 text-xs">
                <span class="text-emerald-800">Hijau · Masuk</span>
                <span class="text-red-800">Merah · Libur</span>
                <span class="text-slate-600">Abu-abu · Belum tercatat</span>
              </p>
            } @else {
              <p class="text-sm text-slate-600">Rincian per tanggal belum tersedia.</p>
            }
          } @else {
            <p class="text-sm text-slate-600">Belum ada rekap untuk periode ini.</p>
          }
        </div>
      }
    </app-modal>
  `,
})
export class TechnicianAttendanceComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private destroyRef = inject(DestroyRef);
  private latestRecap = latestRequest();
  private timer?: ReturnType<typeof setInterval>;
  private request = 0;
  today = signal<TodayAttendance | null>(null); salary = signal<PayrollRow | null>(null);
  busy = signal(false); error = signal(''); message = signal('');
  recapOpen = signal(false);
  recapLoading = signal(false);
  recapError = signal('');
  recap = signal<PayrollRow | null>(null);
  recapMonth = '';
  readonly weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  readonly attendanceLabels: Record<AttendanceDay['status'], string> = {
    PRESENT: 'Masuk', LEAVE: 'Libur', NONE: 'Belum tercatat',
  };
  ngOnInit() { this.load(); this.timer = setInterval(() => { if (!document.hidden && !this.busy()) this.load(); }, 30000); }
  ngOnDestroy() { clearInterval(this.timer); }
  load() {
    const request = ++this.request;
    forkJoin({ today: this.api.get<TodayAttendance>('/employee/attendance'), salary: this.api.get<PayrollReport>('/employee/attendance/salary') }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: r => { if (request !== this.request) return; this.today.set(r.today); this.salary.set(r.salary.data[0] ?? null); this.error.set(''); }, error: e => { if (request !== this.request) return; this.today.set(null); this.salary.set(null); this.error.set(e.message); } });
  }
  submit(action: string) {
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.message.set('');
    this.api.post<{message: string}>('/employee/attendance/' + action, {}).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({ next: r => { this.message.set(r.message); this.load(); }, error: e => { this.error.set(e.message); } });
  }
  openRecap(today: string) {
    this.recapOpen.set(true);
    this.loadRecap(today.slice(0, 7));
  }
  loadRecap(month: string) {
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) return;
    this.recapMonth = month;
    this.recapError.set('');
    this.recapLoading.set(true);
    this.recap.set(null);
    this.api.get<PayrollReport>('/employee/attendance/salary?month=' + encodeURIComponent(month)).pipe(this.latestRecap).subscribe({
      next: report => { this.recap.set(report.data[0] ?? null); this.recapLoading.set(false); },
      error: error => { this.recapError.set(error.message); this.recapLoading.set(false); },
    });
  }
  calendarOffset(date: string) {
    return this.weekdays.slice(0, (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7);
  }
  time(value?: string | null) { return value ? new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value)) : '-'; }
  money(value: number) { return 'Rp ' + value.toLocaleString('id-ID'); }
}
