const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const num = (n, d = 1) => (+n).toLocaleString('en-IN', { maximumFractionDigits: d });
const KEY = 'wattwise.v1';
const COLORS = ['#10b981', '#3b82f6', '#f5b301', '#f97316', '#ef4444', '#8b5cf6'];
const TIPS = [
  ['Air Conditioning', '❄️', 'Set AC to 24–26°C', 'Each degree higher can cut AC power use by roughly 6%.', '₹200–600/mo', 'Easy'],
  ['Air Conditioning', '🌀', 'Use fan with AC', 'A fan lets you feel cooler at a higher thermostat setting.', '₹100–300/mo', 'Easy'],
  ['Air Conditioning', '🧹', 'Clean AC filters monthly', 'Clogged filters make the compressor work harder.', '₹100–250/mo', 'Medium'],
  ['Lighting', '💡', 'Switch to LED bulbs', 'LEDs use about 80% less power than incandescent bulbs.', '₹50–200/mo', 'Easy'],
  ['Lighting', '☀️', 'Use natural daylight', 'Open curtains and switch off lights in the daytime.', '₹30–100/mo', 'Easy'],
  ['Kitchen Appliances', '🚿', 'Limit geyser time', 'Use a timer; heat water only as long as needed.', '₹150–400/mo', 'Easy'],
  ['Kitchen Appliances', '🍲', 'Match cookware to burner/microwave', 'Covered pots and right-sized loads cook faster.', '₹40–120/mo', 'Medium'],
  ['Refrigeration', '🧊', 'Keep fridge 3–4 in from wall', 'Better airflow reduces compressor run time.', '₹50–150/mo', 'Easy'],
  ['Refrigeration', '🚪', 'Do not keep door open', 'Plan what you need before opening; check door seals.', '₹40–120/mo', 'Easy'],
  ['Electronics', '🔌', 'Avoid standby power', 'Switch off at the plug: TV, set-top box, chargers.', '₹50–150/mo', 'Easy'],
  ['Electronics', '💻', 'Enable sleep modes', 'Set laptops and PCs to sleep after short idle time.', '₹30–100/mo', 'Easy'],
  ['General Household Habits', '🧺', 'Run full washing loads', 'Fewer, fuller loads use less electricity.', '₹40–100/mo', 'Easy'],
  ['General Household Habits', '⏱️', 'Shift heavy use off-peak', 'Run pumps and iron in short planned batches.', '₹30–120/mo', 'Medium']
];

const App = {
  data: null, tariffs: null,
  st: { state: 'Maharashtra', days: 30, profile: 'medium', season: 'custom', apps: [], theme: 'light', saved: [], sim: {} },
  page: 'calc', editId: null, nid: 1,

  async init() {
    try {
      const [a, t] = await Promise.all([fetch('data/appliances.json').then(r => r.json()), fetch('data/tariffs.json').then(r => r.json())]);
      this.data = a; this.tariffs = t.states;
    } catch (e) {
      $('#app-main').innerHTML = '<div class="empty"><h2>Could not load data files</h2><p>Serve the folder over HTTP (e.g. GitHub Pages or <code>python -m http.server</code>).</p></div>';
      return;
    }
    this.load();
    $('#stateSel').innerHTML = Object.keys(this.tariffs).map(s => `<option>${s}</option>`).join('');
    $('#profileSel').innerHTML = Object.entries(this.data.profiles).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
    $('#catalogSel').innerHTML = this.data.catalog.map(c => `<option value="${c.key}">${c.icon} ${c.name}</option>`).join('') + '<option value="custom">➕ Custom appliance</option>';
    this.bind();
    this.applyTheme();
    this.fromHash();
    if (!this.st.apps.length) this.setProfile(this.st.profile, true);
    this.syncControls();
    this.go(this.page);
    $('#loading').remove();
    window.lucide && lucide.createIcons();
  },

  /* ---------- state & storage ---------- */
  load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) Object.assign(this.st, s); } catch (e) { }
    this.st.apps.forEach(a => this.nid = Math.max(this.nid, a.id + 1));
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.st)); } catch (e) { } },
  tariff() { return this.tariffs[this.st.state] || Object.values(this.tariffs)[0]; },
  units(a) { return TariffEngine.applianceUnits(a, this.st.days); },
  totalUnits(apps = this.st.apps) { return apps.reduce((t, a) => t + this.units(a), 0); },
  billFor(apps) { return TariffEngine.bill(this.totalUnits(apps), this.tariff(), this.st.days); },
  simApps() { return this.st.apps.map(a => ({ ...a, ...(this.st.sim[a.id] || {}) })); },
  clamp(v, lo, hi) { v = parseFloat(v); return isNaN(v) ? lo : Math.min(hi, Math.max(lo, v)); },

  /* ---------- profiles / appliances ---------- */
  mk(key, qty, hrs) {
    const c = this.data.catalog.find(x => x.key === key);
    return { id: this.nid++, key, name: c.name, icon: c.icon, w: c.w, qty, hrs };
  },
  setProfile(p, silent) {
    this.st.profile = p;
    this.st.apps = this.data.profiles[p].list.map(([k, q, h]) => this.mk(k, q, h));
    this.st.sim = {}; this.st.season = 'custom';
    this.save();
    if (!silent) { this.syncControls(); this.renderAll(true); }
  },
  applySeason(s) {
    const m = this.data.seasons[s];
    this.st.apps.forEach(a => { if (a.key in m) a.hrs = m[a.key]; });
    this.st.season = s; this.st.sim = {};
    this.save(); this.syncControls(); this.renderAll(true);
    this.toast(`${s[0].toUpperCase() + s.slice(1)} preset applied`);
  },
  confirm(title, msg, ok) {
    $('#cfTitle').textContent = title; $('#cfMsg').textContent = msg;
    const d = $('#confirmDlg'); d.showModal();
    $('#cfOk').onclick = () => { d.close(); ok(); };
  },
  toast(m, err) {
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : ''); t.textContent = m; t.setAttribute('role', 'status');
    $('#toasts').append(t); setTimeout(() => t.remove(), 2800);
  },

  /* ---------- events ---------- */
  bind() {
    $$('[data-nav]').forEach(b => b.onclick = () => this.go(b.dataset.nav));
    $('#stateSel').onchange = e => { this.st.state = e.target.value; this.save(); this.renderAll(); };
    $('#daysIn').oninput = e => { this.st.days = Math.round(this.clamp(e.target.value, 1, 62)); this.save(); this.renderAll(); };
    $('#profileSel').onchange = e => {
      const p = e.target.value;
      if (this.st.apps.length && p !== this.st.profile) this.confirm('Replace appliances?', 'Selecting a profile replaces your current appliance list.', () => this.setProfile(p));
      else this.setProfile(p);
      $('#profileSel').value = this.st.profile;
    };
    $$('[data-season]').forEach(b => b.onclick = () => {
      const s = b.dataset.season;
      if (s === 'custom') { this.st.season = 'custom'; this.save(); this.syncControls(); return; }
      this.confirm('Apply ' + s + ' preset?', 'This replaces usage hours for AC, fans, geyser, fridge and lights. Your custom hours will be overwritten.', () => this.applySeason(s));
    });
    $('#themeBtn').onclick = () => { this.st.theme = this.st.theme === 'dark' ? 'light' : 'dark'; this.save(); this.applyTheme(); this.renderAll(); };
    $('#shareBtn').onclick = () => this.share();
    $('#addBtn').onclick = () => this.openDlg();
    $('#catalogSel').onchange = () => this.fillDlg();
    $('#appForm').onsubmit = e => { e.preventDefault(); this.submitDlg(); };
    $('#dlgCancel').onclick = () => $('#appDlg').close();
    $('#cfCancel').onclick = () => $('#confirmDlg').close();
    $('#printBtn').onclick = () => window.print();
    $('#resetSim').onclick = () => { this.st.sim = {}; this.save(); this.renderSim(); this.toast('Scenario reset'); };
    $('#ledBtn').onclick = () => {
      this.st.apps.forEach(a => { if (/bulb|tube/i.test(a.name) && a.w > 12) this.st.sim[a.id] = { ...(this.st.sim[a.id] || {}), w: 9 }; });
      this.save(); this.renderSim();
      this.toast(this.st.apps.some(a => /bulb|tube/i.test(a.name) && a.w > 12) ? 'Bulbs swapped to 9W LED in scenario' : 'No non-LED bulbs found');
    };
    $('#saveSim').onclick = () => {
      const base = this.billFor(this.st.apps), opt = this.billFor(this.simApps());
      if (!Object.keys(this.st.sim).length) return this.toast('Change a slider first', true);
      if (this.st.saved.length >= 6) this.st.saved.shift();
      this.st.saved.push({ name: 'Scenario ' + (this.st.saved.length + 1), units: opt.units, total: opt.total, save: base.total - opt.total, slab: opt.currentSlab + 1 });
      this.save(); this.renderSaved(); this.toast('Scenario saved');
    };
    $('#clearSaved').onclick = () => { this.st.saved = []; this.save(); this.renderSaved(); };
    $('#tipCats').onclick = e => { const b = e.target.closest('button'); if (b) { this.tipCat = b.dataset.cat; this.renderTips(); } };
    $('#expandBtn').onclick = () => { const p = $('#detailPanel'); p.hidden = !p.hidden; $('#expandBtn').setAttribute('aria-expanded', !p.hidden); };
    $('#appList').addEventListener('input', e => {
      const el = e.target, id = +el.closest('[data-id]').dataset.id, a = this.st.apps.find(x => x.id === id);
      const f = el.dataset.f, lim = { w: [0, 10000], qty: [1, 50], hrs: [0, 24] }[f];
      const raw = parseFloat(el.value);
      const bad = isNaN(raw) || raw < lim[0] || raw > lim[1];
      el.classList.toggle('invalid', bad);
      el.closest('.app').querySelector('.err').textContent = bad ? `${f === 'w' ? 'Wattage' : f === 'qty' ? 'Quantity' : 'Hours'} must be ${lim[0]}–${lim[1]}` : '';
      if (bad) return;
      a[f] = f === 'qty' ? Math.round(raw) : raw; this.save(); this.renderAll(false, true);
    });
    $('#appList').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = +b.closest('[data-id]').dataset.id;
      if (b.dataset.act === 'edit') this.openDlg(id);
      if (b.dataset.act === 'del') this.confirm('Remove appliance?', 'This appliance will be removed from the calculation.', () => { this.st.apps = this.st.apps.filter(a => a.id !== id); delete this.st.sim[id]; this.save(); this.renderAll(true); });
    });
    window.addEventListener('resize', () => this.renderAll(false, true));
  },
  syncControls() {
    $('#stateSel').value = this.st.state; $('#daysIn').value = this.st.days; $('#profileSel').value = this.st.profile;
    $$('[data-season]').forEach(b => b.classList.toggle('on', b.dataset.season === this.st.season));
  },
  applyTheme() { document.documentElement.dataset.theme = this.st.theme; $('#themeBtn').textContent = this.st.theme === 'dark' ? '☀️' : '🌙'; },
  go(p) {
    this.page = p;
    $$('.page').forEach(s => s.hidden = s.id !== 'p-' + p);
    $$('[data-nav]').forEach(b => { b.classList.toggle('on', b.dataset.nav === p); b.setAttribute('aria-current', b.dataset.nav === p ? 'page' : 'false'); });
    this.renderAll(true); window.scrollTo(0, 0);
  },

  /* ---------- dialog ---------- */
  openDlg(id) {
    this.editId = id || null;
    const a = this.st.apps.find(x => x.id === id);
    $('#dlgTitle').textContent = a ? 'Edit appliance' : 'Add appliance';
    $('#catalogSel').parentElement.hidden = !!a;
    $('#fName').value = a ? a.name : ''; $('#fIcon').value = a ? a.icon : '🔌';
    $('#fW').value = a ? a.w : 100; $('#fQ').value = a ? a.qty : 1; $('#fH').value = a ? a.hrs : 2;
    $('#fErr').textContent = ''; if (!a) { $('#catalogSel').selectedIndex = 0; this.fillDlg(); }
    $('#appDlg').showModal();
  },
  fillDlg() {
    const c = this.data.catalog.find(x => x.key === $('#catalogSel').value);
    if (c) { $('#fName').value = c.name; $('#fIcon').value = c.icon; $('#fW').value = c.w; }
    else { $('#fName').value = ''; $('#fIcon').value = '🔌'; }
  },
  submitDlg() {
    const name = $('#fName').value.trim(), w = parseFloat($('#fW').value), q = parseFloat($('#fQ').value), h = parseFloat($('#fH').value);
    let err = '';
    if (!name) err = 'Enter an appliance name.';
    else if (isNaN(w) || w < 1 || w > 10000) err = 'Wattage must be between 1 and 10,000 W.';
    else if (isNaN(q) || q < 1 || q > 50 || !Number.isInteger(q)) err = 'Quantity must be a whole number from 1 to 50.';
    else if (isNaN(h) || h < 0 || h > 24) err = 'Daily hours must be between 0 and 24.';
    $('#fErr').textContent = err; if (err) return;
    const icon = $('#fIcon').value.trim() || '🔌';
    if (this.editId) Object.assign(this.st.apps.find(a => a.id === this.editId), { name, icon, w, qty: q, hrs: h });
    else this.st.apps.push({ id: this.nid++, key: 'custom', name, icon, w, qty: q, hrs: h });
    this.st.profile = this.st.profile; this.save(); $('#appDlg').close(); this.renderAll(true);
    this.toast(this.editId ? 'Appliance updated' : 'Appliance added');
  },

  /* ---------- share ---------- */
  share() {
    const p = { s: this.st.state, d: this.st.days, a: this.st.apps.map(a => [a.name, a.icon, a.w, a.qty, a.hrs]), sim: this.st.apps.map(a => this.st.sim[a.id] ? [this.st.sim[a.id].hrs ?? null, this.st.sim[a.id].w ?? null] : null) };
    const hash = '#s=' + btoa(unescape(encodeURIComponent(JSON.stringify(p))));
    const url = location.href.split('#')[0] + hash;
    history.replaceState(null, '', hash);
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => this.toast('Share link copied'), () => { prompt('Copy this link', url); });
  },
  fromHash() {
    const m = location.hash.match(/^#s=(.+)$/); if (!m) return;
    try {
      const p = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
      if (!this.tariffs[p.s] || !Array.isArray(p.a) || p.a.length > 40) throw 0;
      this.st.state = p.s; this.st.days = this.clamp(p.d, 1, 62); this.st.sim = {};
      this.st.apps = p.a.map((r, i) => {
        const a = { id: this.nid++, key: 'custom', name: String(r[0]).slice(0, 40), icon: String(r[1]).slice(0, 4), w: this.clamp(r[2], 0, 10000), qty: Math.round(this.clamp(r[3], 1, 50)), hrs: this.clamp(r[4], 0, 24) };
        const s = p.sim && p.sim[i]; if (s) { this.st.sim[a.id] = {}; if (s[0] != null) this.st.sim[a.id].hrs = this.clamp(s[0], 0, 24); if (s[1] != null) this.st.sim[a.id].w = this.clamp(s[1], 0, 10000); }
        return a;
      });
      this.st.profile = 'custom'; this.save(); this.toast('Shared configuration loaded');
    } catch (e) { this.toast('Shared link was invalid', true); }
  },

  /* ---------- rendering ---------- */
  renderAll(rebuildList, light) {
    const b = this.billFor(this.st.apps);
    this.renderSummary(b);
    if (this.page === 'calc') { if (rebuildList) this.renderList(b); else this.updateRows(b); this.renderRank(b); this.renderMonthly(); this.renderRecs(b); }
    if (this.page === 'bill') this.renderBill(b);
    if (this.page === 'sim') this.renderSim();
    if (this.page === 'tips') this.renderTips();
    window.lucide && lucide.createIcons();
  },
  renderSummary(b) {
    const d = this.st.days, cards = [
      ['Total Monthly Units', num(b.units) + ' kWh', 'zap'], ['Estimated Bill', inr(b.total), 'indian-rupee', 'hl'],
      ['Fixed Charges', inr(b.fixed), 'lock'], ['Electricity Duty', inr(b.duty), 'landmark'],
      ['Avg Daily Consumption', num(b.units / d, 2) + ' kWh', 'calendar'], ['Est. Daily Cost', inr(b.total / d), 'clock']];
    $('#summary').innerHTML = cards.map(c => `<div class="card stat ${c[3] || ''}"><i data-lucide="${c[2]}"></i><span>${c[0]}</span><b>${c[1]}</b></div>`).join('');
    $('#provider').textContent = `${this.tariff().provider} · MOCK / DEMO tariff`;
  },
  rowCost(a, b) { const u = this.units(a); return b.units ? (b.energy + b.other) * u / b.units * (1 + this.tariff().dutyPct / 100) : 0; },
  renderList(b) {
    $('#appList').innerHTML = this.st.apps.length ? this.st.apps.map(a => `
      <article class="card app" data-id="${a.id}"><div class="app-h"><span class="ico">${esc(a.icon)}</span><h3>${esc(a.name)}</h3>
        <button class="ib" data-act="edit" aria-label="Edit ${esc(a.name)}"><i data-lucide="pencil"></i></button>
        <button class="ib" data-act="del" aria-label="Remove ${esc(a.name)}"><i data-lucide="trash-2"></i></button></div>
        <div class="app-f"><label>Watts<input type="number" inputmode="decimal" data-f="w" min="0" max="10000" value="${a.w}"></label>
        <label>Qty<input type="number" inputmode="numeric" data-f="qty" min="1" max="50" value="${a.qty}"></label>
        <label>Hours/day<input type="number" inputmode="decimal" data-f="hrs" min="0" max="24" step="0.1" value="${a.hrs}"></label></div>
        <p class="err" role="alert"></p><p class="app-s"></p></article>`).join('')
      : '<div class="empty"><h3>No appliances yet</h3><p>Pick a household profile or add an appliance to see your bill.</p></div>';
    this.updateRows(b);
  },
  updateRows(b) {
    $$('#appList .app').forEach(el => {
      const a = this.st.apps.find(x => x.id === +el.dataset.id); if (!a) return;
      const u = this.units(a);
      el.querySelector('.app-s').innerHTML = `<span>${num(u / this.st.days, 2)} kWh/day</span><span>${num(u)} kWh/mo</span><b>${inr(this.rowCost(a, b))}</b>`;
    });
  },
  ranked(b) { return this.st.apps.map(a => ({ a, c: this.rowCost(a, b), u: this.units(a) })).filter(r => r.u > 0).sort((x, y) => y.c - x.c); },
  renderRank(b) {
    const r = this.ranked(b), tot = r.reduce((t, x) => t + x.c, 0) || 1;
    $('#rank').innerHTML = r.length ? r.map((x, i) => `<div class="rk"><span>${i + 1}. ${esc(x.a.icon)} ${esc(x.a.name)}</span><b>${inr(x.c)} · ${num(x.c / tot * 100, 0)}%</b><i style="--w:${x.c / tot * 100}%;--c:${COLORS[i % 6]}"></i></div>`).join('') : '<p class="muted">Add appliances to see the ranking.</p>';
  },
  renderMonthly() {
    const f = [.78, .8, .95, 1.15, 1.28, 1.2, 1.08, 1.08, 1.05, .95, .82, .76], mn = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'], dm = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const base = this.totalUnits() / this.st.days;
    const pts = f.map((k, i) => { const u = base * dm[i] * k; return { u, c: TariffEngine.bill(u, this.tariff(), dm[i]).total }; });
    const mx = Math.max(...pts.map(p => p.c), 1), W = 600, H = 220, bw = W / 12;
    $('#monthly').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulated monthly bill chart">${pts.map((p, i) => {
      const h = p.c / mx * 150, x = i * bw + 8;
      return `<g><title>${mn[i]}: ${num(p.u, 0)} units, ${inr(p.c)}</title><rect x="${x}" y="${170 - h}" width="${bw - 16}" height="${h}" rx="5" fill="var(--blue)" opacity=".85"/><text x="${x + (bw - 16) / 2}" y="${164 - h}" text-anchor="middle" class="sv">${inr(p.c).replace('₹', '')}</text><text x="${x + (bw - 16) / 2}" y="190" text-anchor="middle" class="sl">${mn[i]}</text><text x="${x + (bw - 16) / 2}" y="206" text-anchor="middle" class="sl2">${num(p.u, 0)}u</text></g>`;
    }).join('')}</svg>`;
  },
  renderRecs(b) {
    const r = this.ranked(b), out = [];
    if (r.length) {
      const t = r[0], share = t.c / r.reduce((s, x) => s + x.c, 0) * 100;
      out.push(`Your ${t.a.name} contributes the highest share (${num(share, 0)}%) of your estimated bill.`);
      if (t.a.hrs >= 1) {
        const apps = this.st.apps.map(a => a.id === t.a.id ? { ...a, hrs: a.hrs - 1 } : a);
        out.push(`Using ${t.a.name} 1 hour less per day could save about ${inr(b.total - this.billFor(apps).total)} per month.`);
      }
    }
    if (b.toNext != null && b.toNext < b.units * 0.15 + 5) out.push(`You are ${num(b.toNext, 0)} units away from the next tariff slab (${inr(b.slabs[Math.min(b.currentSlab + 1, b.slabs.length - 1)].rate)}/unit). Trimming a little keeps you in the cheaper slab.`);
    const sb = this.st.apps.filter(a => /router|wi-?fi/i.test(a.name) === false && a.hrs >= 20 && a.w > 100);
    if (sb.length) out.push(`${sb.map(a => a.name).join(', ')} run ${num(sb[0].hrs, 0)}+ hours a day. Check efficiency ratings and settings.`);
    const old = this.st.apps.filter(a => /bulb|tube/i.test(a.name) && a.w > 12);
    if (old.length) out.push('Some bulbs draw over 12 W. Switching to 9 W LEDs lowers your lighting load.');
    $('#recs').innerHTML = out.length ? out.map(t => `<li>${esc(t)}</li>`).join('') : '<li>Add appliances to get personalised recommendations.</li>';
  },
  slabBar(b, el) {
    const total = Math.max(b.units, b.slabs.reduce((t, s) => t + (s.to == null ? 0 : s.to - s.from), 0) * 1.0, 1);
    const lastFrom = b.slabs[b.slabs.length - 1].from, span = Math.max(b.units, lastFrom) * 1.15 + 10;
    const segs = b.slabs.map((s, i) => {
      const end = s.to == null ? span : s.to, w = (end - s.from) / span * 100, fill = s.units / Math.max(end - s.from, .001);
      return `<div class="seg" style="width:${w}%;--c:${COLORS[i % 6]}" title="${num(s.from, 0)}–${s.to == null ? '∞' : num(s.to, 0)} units @ ₹${s.rate}"><i style="width:${Math.min(1, fill) * 100}%"></i><span>₹${s.rate}</span></div>`;
    }).join('');
    const nxt = b.toNext == null ? 'You are in the highest slab.' : `${num(b.toNext, 0)} units until the next slab.`;
    el.innerHTML = `<div class="slabbar">${segs}<em class="marker" style="left:${Math.min(b.units / span * 100, 100)}%"><b>${num(b.units, 0)}u</b></em></div><p class="muted">Currently in slab ${b.currentSlab + 1} of ${b.slabs.length}. ${nxt}</p>`;
  },
  renderBill(b) {
    this.slabBar(b, $('#slabViz'));
    $('#slabRows').innerHTML = b.slabs.map((s, i) => `<tr class="${i === b.currentSlab ? 'cur' : ''}"><td>${num(s.from, 0)}–${s.to == null ? 'above' : num(s.to, 0)}</td><td>${num(s.units, 1)}</td><td>₹${s.rate}</td><td>${inr(s.cost)}</td></tr>`).join('');
    const t = this.tariff();
    $('#chargeRows').innerHTML = `<tr><td>Energy charge</td><td>${inr(b.energy)}</td></tr><tr><td>Fixed monthly charge</td><td>${inr(b.fixed)}</td></tr><tr><td>Other charges (₹${t.fuelPerUnit}/unit)</td><td>${inr(b.other)}</td></tr><tr><td>Electricity duty (${t.dutyPct}%)</td><td>${inr(b.duty)}</td></tr><tr class="tot"><td>Estimated payable</td><td>${inr(b.total)}</td></tr>`;
    const used = b.slabs.filter(s => s.units > 0);
    $('#detailPanel').innerHTML = `<h4>How this is calculated</h4><ol>${used.map(s => `<li>${num(s.units, 1)} units × ₹${s.rate} = ${inr(s.cost)}</li>`).join('')}<li>Energy charge = ${inr(b.energy)}</li><li>Other = ${num(b.units, 1)} × ₹${t.fuelPerUnit} = ${inr(b.other)}</li><li>Fixed = ${inr(b.fixed)}</li><li>Duty = ${t.dutyPct}% × (${inr(b.energy)} + ${inr(b.fixed)} + ${inr(b.other)}) = ${inr(b.duty)}</li><li><b>Total = ${inr(b.total)}</b></li></ol><p class="muted">Units are charged progressively: each slab applies only to units inside it. Slab limits scale with billing days (${this.st.days}/30). Mock tariff; not an official rate.</p>`;
  },
  renderSim() {
    const base = this.billFor(this.st.apps), opt = this.billFor(this.simApps());
    $('#simList').innerHTML = this.st.apps.map(a => {
      const cur = this.st.sim[a.id]?.hrs ?? a.hrs, one = this.billFor(this.st.apps.map(x => x.id === a.id ? { ...x, ...(this.st.sim[a.id] || {}) } : x));
      const sv = base.total - one.total;
      return `<div class="card sl" data-id="${a.id}"><div class="app-h"><span class="ico">${esc(a.icon)}</span><h3>${esc(a.name)}</h3><b class="${sv > 0.5 ? 'good' : ''}">${sv > 0.5 ? 'Saves ' + inr(sv) : '—'}</b></div>
      <p class="muted">Before: ${num(a.hrs, 1)} h/day → After: <b>${num(cur, 1)} h/day</b>${this.st.sim[a.id]?.w ? ` · ${this.st.sim[a.id].w} W` : ''}</p>
      <input type="range" min="0" max="24" step="0.5" value="${cur}" aria-label="${esc(a.name)} hours per day"></div>`;
    }).join('') || '<div class="empty"><p>Add appliances on the Calculator page first.</p></div>';
    $$('#simList input[type=range]').forEach(r => r.oninput = () => {
      const id = +r.closest('[data-id]').dataset.id;
      this.st.sim[id] = { ...(this.st.sim[id] || {}), hrs: +r.value };
      this.save(); this.updateSim();
      const a = this.st.apps.find(x => x.id === id), one = this.billFor(this.st.apps.map(x => x.id === id ? { ...x, ...this.st.sim[id] } : x)), sv = base.total - one.total;
      const c = r.closest('.sl'); c.querySelector('p').innerHTML = `Before: ${num(a.hrs, 1)} h/day → After: <b>${num(+r.value, 1)} h/day</b>${this.st.sim[id].w ? ` · ${this.st.sim[id].w} W` : ''}`;
      c.querySelector('.app-h b').textContent = sv > 0.5 ? 'Saves ' + inr(sv) : '—'; c.querySelector('.app-h b').className = sv > 0.5 ? 'good' : '';
    });
    this.updateSim(); this.renderSaved();
  },
  updateSim() {
    const base = this.billFor(this.st.apps), opt = this.billFor(this.simApps());
    const su = base.units - opt.units, sm = base.total - opt.total, pct = base.total ? sm / base.total * 100 : 0;
    const col = (t, b, cls) => `<div class="card cmp ${cls}"><h3>${t}</h3><p>Monthly units<b>${num(b.units)}</b></p><p>Estimated bill<b>${inr(b.total)}</b></p><p>Slab<b>${b.currentSlab + 1} (₹${b.slabs[b.currentSlab].rate}/u)</b></p></div>`;
    $('#cmp').innerHTML = col('Current usage', base, '') + col('Optimized usage', opt, 'opt') +
      `<div class="card cmp sav"><h3>Savings</h3><p>Units saved<b>${num(su)}</b></p><p>Money saved<b>${inr(sm)}</b></p><p>Reduction<b>${num(pct)}%</b></p><div class="meter"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div></div>`;
    this.slabBar(opt, $('#simSlab'));
  },
  renderSaved() {
    $('#savedBox').hidden = !this.st.saved.length;
    $('#savedRows').innerHTML = this.st.saved.map(s => `<tr><td>${esc(s.name)}</td><td>${num(s.units)}</td><td>${inr(s.total)}</td><td>${s.slab}</td><td class="good">${inr(s.save)}</td></tr>`).join('');
  },
  tipCat: 'All',
  renderTips() {
    const cats = ['All', ...new Set(TIPS.map(t => t[0]))];
    $('#tipCats').innerHTML = cats.map(c => `<button data-cat="${c}" class="chip ${c === this.tipCat ? 'on' : ''}">${c}</button>`).join('');
    $('#tipGrid').innerHTML = TIPS.filter(t => this.tipCat === 'All' || t[0] === this.tipCat).map(t => `<article class="card tip"><span class="ico">${t[1]}</span><h3>${t[2]}</h3><p>${t[3]}</p><div><span class="pill">${t[4]}</span><span class="pill d-${t[5]}">${t[5]}</span></div></article>`).join('');
  }
};
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
document.addEventListener('DOMContentLoaded', () => App.init());
