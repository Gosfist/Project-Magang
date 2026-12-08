type ServiceAccount = {
  terminations?: readonly unknown[];
  manualIsolated: boolean;
  isActive: boolean;
  package: { isActive: boolean };
  paymentPromises: readonly { deadline: Date }[];
  expiresAt: Date | null;
};

export function accountServiceStatus(account: ServiceAccount, now = Date.now()): 'Aktif' | 'Isolir' | 'Berhenti Langganan' {
  if (account.terminations?.length) return 'Berhenti Langganan';
  const promise = account.paymentPromises[0];
  const withinPeriod = promise ? promise.deadline.getTime() > now
    : !account.expiresAt || account.expiresAt.getTime() + 86_400_000 > now;
  return !account.manualIsolated && account.isActive && account.package.isActive && withinPeriod ? 'Aktif' : 'Isolir';
}
