import { Component, signal } from '@angular/core';
import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthService } from '../services/auth.service';
import { authGuard } from './auth.guard';

@Component({ standalone: true, template: 'Login form' })
class Login {}
@Component({ standalone: true, template: 'Dashboard' })
class Dashboard {}

describe('Login route session protection', () => {
  const user = signal<{ role: string } | null>(null);
  const loading = signal(false);

  beforeEach(() => {
    user.set(null);
    loading.set(false);
    const loginRoute = routes.find(route => route.path === 'login')!;
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: { user, loading } },
      provideRouter([
        { path: 'login', component: Login, canActivate: loginRoute.canActivate },
        { path: 'dashboard', component: Dashboard, canActivate: [authGuard] },
      ]),
    ] });
  });

  for (const role of ['admin', 'finance', 'sales', 'kolektor', 'teknisi']) {
    it(`redirects an authenticated ${role} from /login to /dashboard`, async () => {
      user.set({ role });
      const harness = await RouterTestingHarness.create('/login');
      expect(TestBed.inject(Router).url).toBe('/dashboard');
      expect(harness.routeNativeElement?.textContent).toBe('Dashboard');
    });
  }

  it('allows visitors without a session to open /login', async () => {
    const harness = await RouterTestingHarness.create('/login');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeNativeElement?.textContent).toBe('Login form');
  });

  for (const valid of [true, false]) {
    it(`waits for session restoration before ${valid ? 'redirecting to dashboard' : 'showing login for an expired session'}`, fakeAsync(() => {
      loading.set(true);
      let harness: RouterTestingHarness | undefined;
      void RouterTestingHarness.create('/login').then(result => { harness = result; });
      flushMicrotasks();
      expect(harness).toBeUndefined();
      user.set(valid ? { role: 'sales' } : null);
      loading.set(false);
      tick(50);
      flushMicrotasks();
      expect(TestBed.inject(Router).url).toBe(valid ? '/dashboard' : '/login');
      expect(harness?.routeNativeElement?.textContent).toBe(valid ? 'Dashboard' : 'Login form');
    }));
  }
});
