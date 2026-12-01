// Half-open residency intervals. Allocator pools must be provided as incremental storage,
// never added to their own tensor allocations. Aliased live intervals share storage_id.
export function simulateTrainingMemory(trainingCase, candidate) {
  const issues = [], events = candidate.events;
  const ids = new Set(), rankIds = new Set(trainingCase.ranks.map(rank => rank.id));
  if (rankIds.size !== trainingCase.ranks.length) issues.push({code:'MEMORY_DUPLICATE_RANK'});
  for (const rank of trainingCase.ranks) {
    if (!(rank.safety_bytes >= 0 && rank.safety_bytes < rank.capacity_bytes)) issues.push({code:'MEMORY_INVALID_BUDGET',rank:rank.id});
    if (!events.some(event=>event.rank===rank.id && event.space==='device')) issues.push({code:'MEMORY_RANK_UNCOVERED',rank:rank.id});
  }
  for (const event of events) {
    if (ids.has(event.id)) issues.push({ code: 'MEMORY_DUPLICATE_EVENT', id: event.id });
    ids.add(event.id);
    if (!rankIds.has(event.rank)) issues.push({ code: 'MEMORY_UNKNOWN_RANK', id: event.id });
    if (!(event.end_ms > event.start_ms) || !Number.isFinite(event.bytes) || event.bytes < 0)
      issues.push({ code: 'MEMORY_INVALID_INTERVAL', id: event.id });
  }
  const ranks = trainingCase.ranks.map(rank => {
    const own = events.filter(event => event.rank === rank.id);
    const times = [...new Set(own.flatMap(event => [event.start_ms, event.end_ms]))].sort((a,b) => a-b);
    const samples = times.map(time => {
      const live = own.filter(event => event.start_ms <= time && time < event.end_ms);
      const storage = new Map();
      for (const event of live) {
        const key = `${event.space}:${event.storage_id}`;
        const entry = storage.get(key);
        if (!entry || event.bytes > entry.bytes) storage.set(key, event);
      }
      const device = [...storage.values()].filter(event => event.space === 'device');
      const host = [...storage.values()].filter(event => event.space === 'host');
      return { time_ms: time, device_bytes: device.reduce((sum,event) => sum+event.bytes,0),
        host_bytes: host.reduce((sum,event) => sum+event.bytes,0), objects: [...storage.values()] };
    });
    const peak = samples.reduce((best, row) => row.device_bytes > best.device_bytes ? row : best,
      { time_ms: 0, device_bytes: 0, host_bytes: 0, objects: [] });
    const hostPeak = Math.max(0, ...samples.map(row => row.host_bytes));
    const budget = rank.capacity_bytes-rank.safety_bytes;
    const first = samples.find(row => row.device_bytes > budget || row.host_bytes > rank.host_capacity_bytes);
    return { rank: rank.id, stage: rank.stage, capacity_bytes: rank.capacity_bytes, budget_bytes: budget,
      peak_bytes: peak.device_bytes, peak_time_ms: peak.time_ms, peak_objects: peak.objects,
      host_peak_bytes: hostPeak, host_capacity_bytes: rank.host_capacity_bytes,
      margin_bytes: budget-peak.device_bytes, first_violation: first ?? null,
      intervals: samples.slice(0,-1).filter(row => row.device_bytes > budget || row.host_bytes > rank.host_capacity_bytes)
        .map(row => ({start_ms: row.time_ms, end_ms: times[times.indexOf(row.time_ms)+1]})), samples };
  });
  // Host pools can be shared by ranks. Sum simultaneous residency and deduplicate storage on that host.
  const hostGroups = [...new Set(trainingCase.ranks.map(rank => rank.host_id))].map(hostId => {
    const members = trainingCase.ranks.filter(rank => rank.host_id === hostId);
    const own = events.filter(event => event.space === 'host' && members.some(rank => rank.id === event.rank));
    let peak = 0;
    for (const time of [...new Set(own.flatMap(event => [event.start_ms,event.end_ms]))]) {
      const storage = new Map();
      for (const event of own.filter(item => item.start_ms <= time && time < item.end_ms))
        storage.set(event.storage_id, Math.max(storage.get(event.storage_id) ?? 0,event.bytes));
      peak = Math.max(peak,[...storage.values()].reduce((sum,bytes)=>sum+bytes,0));
    }
    const capacity = Math.min(...members.map(rank => rank.host_capacity_bytes));
    return {host_id:hostId,peak_bytes:peak,capacity_bytes:capacity,over:peak>capacity};
  });
  const worst = ranks.reduce((best,row) => !best || row.margin_bytes < best.margin_bytes ? row : best,null);
  return { valid: issues.length === 0, issues, ranks, hosts: hostGroups, worst_rank: worst?.rank ?? null,
    feasible: issues.length === 0 && ranks.every(rank => rank.margin_bytes >= 0) && hostGroups.every(host => !host.over),
    source_ref: 'docs/strategy-capacity-model.md#residency' };
}
