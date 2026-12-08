export function parseLinuxCpu(stat: string) {
  const match = /^cpu[ \t]+([\d \t]+)/.exec(stat);
  if (!match) return null;

  const times = match[1].trim().split(/\s+/).slice(0, 8).map(Number);
  if (times.length < 4 || !times.every(Number.isSafeInteger)) return null;

  // Guest time is already included in the user and nice counters.
  return {
    total: times.reduce((sum, time) => sum + time, 0),
    idle: times[3] + (times[4] ?? 0),
  };
}

export function parseLinuxMemory(meminfo: string) {
  const fields = new Map(Array.from(meminfo.matchAll(/^(\w+):[ \t]+(\d+)[ \t]+kB\b/gm),
    ([, key, value]) => [key, Number(value)]));
  const total = fields.get('MemTotal');
  const free = fields.get('MemFree');
  if (!total || free === undefined || free > total) return null;

  const unused = free + (fields.get('Buffers') ?? 0) + (fields.get('Cached') ?? 0)
    + (fields.get('SReclaimable') ?? 0);
  const used = total - (unused <= total ? unused : free);
  // The htop 3.3 memory bar includes shared memory in its displayed total.
  const displayedUsed = Math.min(total, used + (fields.get('Shmem') ?? 0));
  return { total: total * 1024, used: displayedUsed * 1024 };
}
