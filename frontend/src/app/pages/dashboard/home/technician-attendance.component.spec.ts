import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { TechnicianAttendanceComponent } from './technician-attendance.component';
describe('Technician attendance', () => {
  function setup(checkIn = false, checkOut = false) {
    const today={today:'2026-11-15',policy:{checkInStart:'08:00',lateAfter:'08:15',checkOutTime:'17:00',autoCheckoutTime:'17:15'},attendance:null,leave:null,canCheckIn:checkIn,canCheckOut:checkOut};
    const get=jasmine.createSpy('get').and.callFake((p:string)=>of(p.endsWith('/salary')?{data:[]}:today));
    const post=jasmine.createSpy('post').and.returnValue(of({message:'Tercatat'}));
    TestBed.configureTestingModule({imports:[TechnicianAttendanceComponent],providers:[{provide:ApiService,useValue:{get,post}}]});const fixture=TestBed.createComponent(TechnicianAttendanceComponent);fixture.detectChanges();return{fixture,component:fixture.componentInstance,get,post};
  }
  it('disables check-in before the server says attendance is open',()=>{
    const{fixture,post}=setup();const buttons=[...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];const button=buttons.find(b=>b.textContent?.includes('Absen Masuk'))!;expect(button.disabled).toBeTrue();button.click();expect(post).not.toHaveBeenCalled();fixture.destroy();
  });
  it('allows early checkout and suppresses duplicate requests',()=>{
    const{fixture,component,post}=setup(false,true);const pending=new Subject<{message:string}>();post.and.returnValue(pending);component.submit('check-out');component.submit('check-out');expect(post.calls.count()).toBe(1);expect(post.calls.mostRecent().args).toEqual(['/employee/attendance/check-out',{}]);pending.next({message:'Tercatat'});pending.complete();expect(component.busy()).toBeFalse();fixture.destroy();
  });
  it('keeps server rejection visible rather than hiding it during refresh',()=>{
    const{fixture,component,post}=setup(true);post.and.returnValue(throwError(()=>new Error('Belum waktunya absen')));component.submit('check-in');fixture.detectChanges();expect(fixture.nativeElement.textContent).toContain('Belum waktunya absen');fixture.destroy();
  });
  it('opens the current month and keeps an older response from replacing the selected month', () => {
    const { fixture, component, get } = setup();
    const older = new Subject();
    const selected = {
      presentDays: 1, leaveDays: 0,
      calendar: [{ date: '2026-10-01', status: 'PRESENT', editable: true }],
    };
    get.and.callFake((path: string) => path.endsWith('2026-11') ? older : of({ data: [selected] }));
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find(button => button.textContent?.trim() === 'Rekap Absensi')!.click();
    expect(get).toHaveBeenCalledWith('/employee/attendance/salary?month=2026-11');
    component.loadRecap('2026-10');
    older.next({ data: [] });
    fixture.detectChanges();
    expect(component.recap()).toEqual(jasmine.objectContaining(selected));
    expect(fixture.nativeElement.textContent).toContain('2026-10-01 Masuk');
    fixture.destroy();
  });
});
