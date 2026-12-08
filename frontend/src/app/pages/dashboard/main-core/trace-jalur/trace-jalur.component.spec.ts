import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { TraceJalurComponent } from './trace-jalur.component';
import { ApiService } from '../../../../core/services/api.service';
import { of } from 'rxjs';

describe('trace location search', () => {
  it('updates options when text or category changes without reloading data', () => {
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: {} }] });
    const component = TestBed.runInInjectionContext(() => new TraceJalurComponent());
    component.options.set([
      { id: '1', namaTitik: 'ODP Utara', tipeTitik: 'odp' },
      { id: '2', namaTitik: 'ODP Selatan', tipeTitik: 'odp' },
      { id: '3', namaTitik: 'ODC Utara', tipeTitik: 'odc' },
    ]);
    component.category = 'odp';
    expect(component.filteredOptions().length).toBe(2);
    component.search = ' utara ';
    expect(component.filteredOptions().map(item => item.id)).toEqual(['1']);
    component.category = 'odc';
    expect(component.filteredOptions().map(item => item.id)).toEqual(['3']);
  });

  it('ticks uptime locally and refreshes session data for the traced customers only', fakeAsync(() => {
    const node = { id: '1', namaTitik: 'ODC Utara', tipeTitik: 'odc' };
    const path = [
      { id: '0', namaTitik: 'Server', jarakKabel: null },
      { ...node, jarakKabel: 400 },
      { id: '2', namaTitik: 'ODP Utara', jarakKabel: 0 },
      { id: '3', namaTitik: 'ODP Timur', jarakKabel: null },
    ];
    const get = jasmine.createSpy('get').and.callFake((url: string) => of(url.includes('/sessions?')
      ? { data: [
          { id: '4', online: false, uptime: null },
          { id: '5', online: true, uptime: '2s' },
        ] }
      : url.endsWith('/options')
      ? { data: [node] }
      : { selectedNode: node, paths: [path], traceNodeCount: path.length, customers: [
          { id: '4', customerNumber: '000004', customerName: 'Pelanggan Utara', status: 'Aktif', online: true, uptime: '5996s' },
          { id: '5', customerNumber: '000005', customerName: 'Pelanggan Timur', status: 'Isolir', online: false, uptime: null },
          { id: '6', customerNumber: '000006', customerName: 'Pelanggan Barat', status: 'Aktif', online: null, uptime: null },
        ] }));
    TestBed.configureTestingModule({ imports: [TraceJalurComponent], providers: [{ provide: ApiService, useValue: { get } }] });
    const fixture = TestBed.createComponent(TraceJalurComponent);
    fixture.detectChanges();
    const trace = fixture.componentInstance;
    trace.category = 'odc';
    trace.search = node.namaTitik;
    trace.onSearchChange();
    trace.submit();
    fixture.detectChanges();
    const labels = fixture.nativeElement.querySelectorAll('[aria-label^="Jarak kabel"]') as NodeListOf<HTMLElement>;
    expect(Array.from(labels, label => label.textContent?.trim())).toEqual(['400m', '0m', '—']);
    const table: HTMLElement = fixture.nativeElement.querySelector('table');
    expect(table.textContent).toContain('000004');
    expect(table.textContent).toContain('Pelanggan Utara');
    expect(table.textContent).toContain('1j 39m 56d');
    expect(table.textContent).toContain('Isolir');
    expect(Array.from(table.querySelectorAll('th'), th => th.textContent?.trim()).slice(-3)).toEqual(['Status', 'Sesi', 'Uptime']);
    expect(Array.from(table.querySelectorAll('tbody td:nth-child(5)'), td => td.textContent?.trim())).toEqual(['Online', 'Offline', 'Belum diketahui']);
    expect(table.textContent).toContain('—');
    tick(1000);
    fixture.detectChanges();
    expect(table.textContent).toContain('1j 39m 57d');
    tick(4000);
    fixture.detectChanges();
    expect(get).toHaveBeenCalledWith('/main-core/trace/sessions?ids=4,5,6');
    expect(Array.from(table.querySelectorAll('tbody td:nth-child(5)'), td => td.textContent?.trim())).toEqual(['Offline', 'Online', 'Belum diketahui']);
    expect(Array.from(table.querySelectorAll('tbody td:nth-child(6)'), td => td.textContent?.trim())).toEqual(['—', '2d', '—']);
    fixture.destroy();
  }));
});
