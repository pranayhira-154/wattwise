/* Progressive slab billing engine. Slab limits are defined per 30-day month and scaled by billing days. */
const TariffEngine = {
  applianceUnits(a, days) { return (a.w * a.qty * a.hrs / 1000) * days; },

  bill(units, tariff, days = 30) {
    const scale = days / 30;
    let left = units, prev = 0;
    const slabs = tariff.slabs.map(s => {
      const to = s.upto == null ? null : s.upto * scale;
      const cap = to == null ? Infinity : to - prev;
      const u = Math.max(0, Math.min(left, cap));
      const row = { from: prev, to, rate: s.rate, units: u, cost: u * s.rate };
      left -= u;
      if (to != null) prev = to;
      return row;
    });
    const energy = slabs.reduce((t, s) => t + s.cost, 0);
    const other = units * (tariff.fuelPerUnit || 0);
    const fixed = tariff.fixed || 0;
    const duty = (energy + fixed + other) * (tariff.dutyPct || 0) / 100;
    const total = energy + fixed + other + duty;
    let cur = 0;
    slabs.forEach((s, i) => { if (s.units > 0) cur = i; });
    const nextTo = slabs[cur].to;
    return { units, slabs, energy, other, fixed, duty, total, currentSlab: cur,
      toNext: nextTo == null ? null : Math.max(0, nextTo - units) };
  }
};
if (typeof module !== 'undefined') module.exports = TariffEngine;
