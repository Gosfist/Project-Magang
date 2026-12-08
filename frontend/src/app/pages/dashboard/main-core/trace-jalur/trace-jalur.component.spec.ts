import { TestBed } from '@angular/core/testing';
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

  it('renders the connected customers and their session uptime after tracing a point', () => {
    const node = { id: '1', namaTitik: 'ODC Utara', tipeTitik: 'odc' };
    const get = jasmine.createSpy('get').and.callFake((url: string) => of(url.endsWith('/options')
      ? { data: [node] }
      : { selectedNode: node, paths: [[node]], traceNodeCount: 1, customers: [
          { id: '4', customerNumber: '000004', customerName: 'Pelanggan Utara', status: 'Aktif', uptime: '3700s' },
          { id: '5', customerNumber: '000005', customerName: 'Pelanggan Timur', status: 'Isolir', uptime: null },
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
    const table: HTMLElement = fixture.nativeElement.querySelector('table');
    expect(table.textContent).toContain('000004');
    expect(table.textContent).toContain('Pelanggan Utara');
    expect(table.textContent).toContain('1 jam 1 menit 40 detik');
    expect(table.textContent).toContain('Isolir');
    expect(table.textContent).toContain('—');
  });
});
