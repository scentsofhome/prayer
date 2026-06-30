const STORAGE_VERSION = 'v9';
const LEGACY_VERSION = 'v8';
const STORAGE = {
  state: `opb.${STORAGE_VERSION}.state`,
  legacyState: `opb.${LEGACY_VERSION}.state`,
  favorites: `opb.${STORAGE_VERSION}.favorites`,
  legacyFavorites: `opb.${LEGACY_VERSION}.favorites`,
  font: `opb.${STORAGE_VERSION}.font`,
  legacyFont: `opb.${LEGACY_VERSION}.font`,
  theme: `opb.${STORAGE_VERSION}.theme`,
  legacyTheme: `opb.${LEGACY_VERSION}.theme`,
  focus: `opb.${STORAGE_VERSION}.focus`,
  communion: `opb.${STORAGE_VERSION}.communion`,
  legacyCommunion: `opb.${LEGACY_VERSION}.communion`
};

const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const el = (id) => document.getElementById(id);
const savedState = safeJSON(localStorage.getItem(STORAGE.state), safeJSON(localStorage.getItem(STORAGE.legacyState), {})) || {};

let prayersData = null;
let rulesData = null;
let byId = new Map();
let currentView = savedState.currentView || 'day';
let selectedDay = savedState.selectedDay || dayNames[new Date().getDay()];
let selectedOffice = savedState.selectedOffice || (new Date().getHours() < 15 ? 'Morning' : 'Evening');
let ruleLength = savedState.ruleLength || 'standard';
let openPrayerId = savedState.openPrayerId || null;
let previousView = savedState.previousView || 'library';
let searchQuery = savedState.searchQuery || '';
let favorites = new Set(safeJSON(localStorage.getItem(STORAGE.favorites), safeJSON(localStorage.getItem(STORAGE.legacyFavorites), [])) || []);
let fontScale = clamp(Number(localStorage.getItem(STORAGE.font) || localStorage.getItem(STORAGE.legacyFont) || 1), .86, 1.38);
let communionMode = localStorage.getItem(STORAGE.communion) || localStorage.getItem(STORAGE.legacyCommunion) || 'none';
let focusMode = localStorage.getItem(STORAGE.focus) === 'true';
let isDark = (localStorage.getItem(STORAGE.theme) || localStorage.getItem(STORAGE.legacyTheme)) === 'dark';

const appShell = el('app-shell');
const sidebar = el('sidebar');
const menuBtn = el('menu-btn');
const closeMenuBtn = el('close-menu-btn');
const sidebarBackdrop = el('sidebar-backdrop');
const contentScroll = el('content-scroll');
const contentArea = el('content-area');
const searchInput = el('search-input');
const officeControl = el('office-control');
const ruleLengthSelect = el('rule-length-select');
const todayBtn = el('today-btn');
const fontDownBtn = el('font-down-btn');
const fontUpBtn = el('font-up-btn');
const focusBtn = el('focus-btn');
const focusExitBtn = el('focus-exit-btn');
const themeBtn = el('theme-btn');
const progressBar = el('reading-progress');
const toast = el('toast');
const scrollTopBtn = el('scroll-top-btn');

function safeJSON(raw, fallback=null) { try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; } }
function clamp(n,min,max) { return Math.max(min, Math.min(max, n)); }
function escapeHTML(value) { return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function normalize(value) { return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); }
function isPrayer(p) { return p && p.type === 'prayer'; }
function showToast(message) { toast.textContent = message; toast.classList.add('show'); clearTimeout(showToast.t); showToast.t = setTimeout(()=>toast.classList.remove('show'), 1500); }
function saveState() { localStorage.setItem(STORAGE.state, JSON.stringify({currentView, selectedDay, selectedOffice, ruleLength, openPrayerId, previousView, searchQuery})); }
function saveFavorites() { localStorage.setItem(STORAGE.favorites, JSON.stringify([...favorites])); }
function applyFont() { document.documentElement.style.setProperty('--reader-scale', fontScale.toFixed(2)); localStorage.setItem(STORAGE.font, String(fontScale)); }
function applyTheme() { document.documentElement.toggleAttribute('data-theme', isDark); if(isDark) document.documentElement.setAttribute('data-theme','dark'); else document.documentElement.removeAttribute('data-theme'); localStorage.setItem(STORAGE.theme, isDark ? 'dark' : 'light'); themeBtn.textContent = isDark ? '☾' : '☼'; }
function applyFocus() { document.documentElement.classList.toggle('focus-mode', focusMode); localStorage.setItem(STORAGE.focus, focusMode ? 'true':'false'); }
function resetSearch() { searchQuery=''; if(searchInput.value) searchInput.value=''; }
function unique(arr) { return [...new Set((arr || []).filter(Boolean))]; }
function weekIndex(date = new Date()) { const start = new Date(date.getFullYear(),0,1); const day = Math.floor((date - start) / 86400000); return String((Math.floor(day / 7) % 4) + 1); }

async function init() {
  applyFont(); applyTheme(); applyFocus();
  ruleLengthSelect.value = ruleLength;
  if (searchInput && searchQuery) searchInput.value = searchQuery;
  try {
    const [p, r] = await Promise.all([
      fetch('data/prayers.json', { cache:'no-cache' }).then(x => { if(!x.ok) throw new Error('Missing prayers.json'); return x.json(); }),
      fetch('data/prayer-rules.json', { cache:'no-cache' }).then(x => { if(!x.ok) throw new Error('Missing prayer-rules.json'); return x.json(); })
    ]);
    prayersData = p;
    rulesData = r;
    byId = new Map(p.prayers.filter(isPrayer).map(pr => [pr.id, pr]));
    favorites = new Set([...favorites].filter(id => byId.has(id)));
    saveFavorites();
    buildDayNav();
    updateApp({ animate:false });
  } catch (err) {
    console.error(err);
    contentArea.innerHTML = `<div class="empty-state">The prayer data could not be loaded. Make sure the <code>data/</code> folder was uploaded beside <code>index.html</code>, then refresh.</div>`;
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
  }
}

function buildDayNav() {
  const nav = el('day-nav');
  nav.innerHTML = '';
  dayNames.forEach(day => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'nav-item'; b.textContent = day; b.dataset.day = day;
    nav.appendChild(b);
  });
}
function updateActiveNav() {
  document.querySelectorAll('[data-day]').forEach(b=>b.classList.toggle('active', currentView==='day' && selectedDay===b.dataset.day && !openPrayerId));
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active', currentView===b.dataset.view && !openPrayerId));
  document.querySelectorAll('[data-office]').forEach(b=>b.classList.toggle('active', selectedOffice===b.dataset.office));
  const isDay = currentView==='day' && !openPrayerId;
  officeControl.style.display = isDay ? 'inline-flex' : 'none';
  ruleLengthSelect.style.display = isDay ? 'inline-block' : 'none';
}
function closeMenu() { sidebar.classList.remove('open'); appShell.classList.remove('menu-open'); menuBtn?.setAttribute('aria-expanded','false'); }
function openMenu() { sidebar.classList.add('open'); appShell.classList.add('menu-open'); menuBtn?.setAttribute('aria-expanded','true'); }

function buildRule() {
  const rules = rulesData;
  const day = rules.days[selectedDay];
  const office = rules.officeBase[selectedOffice];
  const wk = weekIndex();
  const cycle = rules.weeklyCycle[wk];
  const psalms = ruleLength === 'short' ? [] : (day?.psalms?.[selectedOffice] || []);
  const cycleIds = cycle?.[selectedOffice.toLowerCase()] || [];
  const communionIds = rules.communionModes[communionMode]?.ids || [];
  let opening = [];
  let body = [];
  let closing = [];
  if (ruleLength === 'short') {
    opening = rules.common.shortOpening;
    body = [...office.short, ...(day.daily || []).slice(0,1)];
    closing = rules.common.closing.slice(-1);
  } else if (ruleLength === 'extended') {
    opening = rules.common.fullOpening;
    body = [...office.main, ...office.standardExtras, ...(day.daily||[]), ...cycleIds, ...office.extendedExtras];
    closing = rules.common.closing;
  } else {
    opening = rules.common.fullOpening;
    body = [...office.main, ...office.standardExtras, ...(day.daily||[]).slice(0,1), ...cycleIds.slice(0,1)];
    closing = rules.common.closing;
  }
  return {
    opening: unique(opening).filter(id=>byId.has(id)),
    body: unique(body).filter(id=>byId.has(id)),
    communion: communionMode === 'none' ? [] : unique(communionIds).filter(id=>byId.has(id)),
    closing: unique(closing).filter(id=>byId.has(id)),
    psalms,
    cycleTitle: cycle?.title || '',
    theme: day?.theme || ''
  };
}

function renderPageHeader(title, subtitle='', kicker='') {
  return `<div class="page-header">${kicker ? `<div class="page-kicker">${escapeHTML(kicker)}</div>`:''}<h2 class="page-title">${escapeHTML(title)}</h2>${subtitle ? `<p class="page-subtitle">${escapeHTML(subtitle)}</p>`:''}</div>`;
}
function renderQuickPrayers() {
  const ids = (rulesData.quickPrayers || []).filter(id => byId.has(id));
  if (!ids.length) return '';
  return `<section class="quick-section"><div class="quick-heading">Quick Prayers</div><div class="quick-grid">${ids.map(id => {
    const p = byId.get(id);
    const label = p.title.replace(/^A Prayer (Before|After) /,'$1 ').replace(/^The /,'').replace('The Jesus Prayer','Jesus Prayer').replace('The Lenten Prayer of Saint Ephrem','St. Ephrem');
    return `<button class="quick-chip" type="button" data-open-prayer="${id}">${escapeHTML(label)}</button>`;
  }).join('')}</div></section>`;
}
function renderPsalmSection(psalms) {
  if(!psalms || !psalms.length) return '';
  return `<section class="psalm-section"><h3>Appointed Psalms</h3><div class="psalm-list">${psalms.map(p=>`<span>${escapeHTML(p)}</span>`).join('')}</div><p class="psalm-note">Read the appointed psalm${psalms.length===1?'':'s'} from an Orthodox Psalter or your parish prayer book.</p></section>`;
}
function renderPrayerCard(prayer, opts={}) {
  if(!isPrayer(prayer)) return '';
  const isFav = favorites.has(prayer.id);
  const text = (prayer.text || []).map(p=>`<p>${escapeHTML(p)}</p>`).join('');
  const context = opts.showCategory ? `<div class="card-context">${escapeHTML(prayer.category)}</div>` : '';
  const actions = opts.actions === false ? '' : `<div class="card-actions"><button class="card-action ${isFav?'starred':''}" type="button" data-fav="${prayer.id}" aria-label="${isFav ? 'Remove from favorites' : 'Add to favorites'}">${isFav?'★':'☆'}</button><button class="card-action" type="button" data-copy="${prayer.id}">Copy</button><button class="card-action" type="button" data-share="${prayer.id}">Share</button></div>`;
  return `<article class="prayer-card" data-id="${prayer.id}"><div class="card-header"><div><h3>${escapeHTML(prayer.title)}</h3>${context}</div>${actions}</div><div class="prayer-text">${text}</div></article>`;
}
function renderSectionLabel(title) {
  return `<div class="rule-section-label">${escapeHTML(title)}</div>`;
}
function renderDay() {
  const rule = buildRule();
  const meta = `<div class="rule-meta"><span class="meta-pill">${escapeHTML(ruleLength[0].toUpperCase()+ruleLength.slice(1))} Rule</span>${rule.cycleTitle?`<span class="meta-pill">${escapeHTML(rule.cycleTitle)}</span>`:''}${communionMode!=='none'?`<span class="meta-pill">${escapeHTML(rulesData.communionModes[communionMode].label)}</span>`:''}</div>`;
  let html = renderPageHeader(`${selectedDay} ${selectedOffice}`, rule.theme, 'Daily Rule') + meta + renderQuickPrayers();
  rule.opening.forEach(id => html += renderPrayerCard(byId.get(id)));
  html += renderPsalmSection(rule.psalms);
  rule.body.forEach(id => html += renderPrayerCard(byId.get(id)));
  if (rule.communion.length) {
    html += renderSectionLabel(rulesData.communionModes[communionMode].label);
    rule.communion.forEach(id => html += renderPrayerCard(byId.get(id), {showCategory:true}));
  }
  rule.closing.forEach(id => html += renderPrayerCard(byId.get(id)));
  return html;
}
function allPrayerIds() { return prayersData.prayers.filter(isPrayer).map(p=>p.id); }
function categoryOrder() { return (prayersData.categories || []).map(c => c.title); }
function groupedPrayers(ids) {
  const groups = new Map();
  ids.map(id=>byId.get(id)).filter(isPrayer).forEach(p => { if(!groups.has(p.category)) groups.set(p.category, []); groups.get(p.category).push(p); });
  const ordered = [];
  categoryOrder().forEach(cat => { if(groups.has(cat)) ordered.push([cat, groups.get(cat)]); });
  [...groups.entries()].forEach(([cat,list]) => { if(!ordered.some(([c])=>c===cat)) ordered.push([cat,list]); });
  return ordered;
}
function renderLibrary(ids=null, title='Prayer Library', subtitle='The full prayer book, organized by section.') {
  const all = ids || allPrayerIds();
  let html = renderPageHeader(title, subtitle, 'Library') + renderQuickPrayers();
  groupedPrayers(all).forEach(([cat, list]) => {
    html += `<div class="category-heading"><span>${escapeHTML(cat)}</span><span>${list.length}</span></div>`;
    list.forEach(p => html += renderPrayerCard(p));
  });
  return html;
}
function renderSearch() {
  const q = searchQuery.trim();
  let html = renderPageHeader('Search', 'Search by title, occasion, saint, phrase, or category.', 'Library');
  if(!q) return html + renderQuickPrayers() + `<div class="empty-state">Type in the search field above, or open a quick prayer.</div>`;
  const nq=normalize(q);
  const results=prayersData.prayers.filter(isPrayer).filter(p => normalize([p.title,p.category,(p.tags||[]).join(' '),(p.text||[]).join(' ')].join(' ')).includes(nq));
  html += `<div class="category-heading"><span>${results.length} result${results.length===1?'':'s'} for “${escapeHTML(q)}”</span><span></span></div>`;
  if(!results.length) return html + `<div class="empty-state">No matching prayer found.</div>`;
  results.forEach(p=>html += renderPrayerCard(p, {showCategory:true}));
  return html;
}
function renderFavorites() {
  const ids=[...favorites].filter(id=>byId.has(id));
  if(!ids.length) return renderPageHeader('Favorites','Star prayers to keep them here.','Library') + renderQuickPrayers() + `<div class="empty-state">No favorites yet.</div>`;
  return renderLibrary(ids, 'Favorites', 'Your saved prayers on this device.');
}
function renderOccasions() {
  const cats = new Set(['Prayers for Others','Various Occasions','Seasons of the Year','Theotokos, Saints & Angels']);
  return renderLibrary(prayersData.prayers.filter(p=>isPrayer(p) && cats.has(p.category)).map(p=>p.id), 'Occasions', 'Prayers for needs, travel, study, work, family, sickness, departed, seasons, saints, and angels.');
}
function renderCommunion() {
  const cats = new Set(['Before Holy Communion','After Holy Communion']);
  return renderLibrary(prayersData.prayers.filter(p=>isPrayer(p) && cats.has(p.category)).map(p=>p.id), 'Holy Communion', 'Preparation and thanksgiving prayers. Follow your parish practice and spiritual father’s guidance.');
}
function renderSettings() {
  const mode = rulesData.communionModes[communionMode]?.label || 'Off';
  return renderPageHeader('Settings', 'Reading controls and rule options.', 'App') + `<div class="settings-grid">
    <div class="settings-card"><h3>Text Size</h3><p>Adjust the prayer text for comfortable reading.</p><div class="settings-row"><button class="tool-btn" data-font="down">A−</button><button class="tool-btn" data-font="up">A+</button><button class="tool-btn" data-font="reset">Reset</button></div></div>
    <div class="settings-card"><h3>Communion Mode</h3><p>Current: ${escapeHTML(mode)}. Add preparation or thanksgiving prayers before the final closing of the daily rule.</p><div class="settings-row"><button class="tool-btn" data-communion="none">Off</button><button class="tool-btn" data-communion="preparation">Before</button><button class="tool-btn" data-communion="thanksgiving">After</button></div></div>
    <div class="settings-card"><h3>Weekly Rotation</h3><p>The daily rule rotates through four emphases: repentance, intercession, saints, and daily life.</p><button class="tool-btn" data-view="day">Open Today</button></div>
    <div class="settings-card"><h3>Offline</h3><p>Once opened from GitHub Pages, this PWA caches the app and data files for offline use.</p></div>
  </div>`;
}
function renderOpenPrayer(id) {
  const p=byId.get(id); if(!p) return renderLibrary();
  return renderPageHeader(p.title, p.category, 'Prayer') + `<div class="settings-row back-row"><button class="tool-btn" data-back>← Back</button></div>` + renderPrayerCard(p, {showCategory:false});
}
function updateApp(options={}) {
  if (typeof options === 'boolean') options = { animate: options };
  const { animate=true, preserveScroll=false } = options;
  if(!prayersData || !rulesData) return;
  const previousTop = contentScroll.scrollTop;
  saveState(); updateActiveNav(); ruleLengthSelect.value = ruleLength;
  let html='';
  if(openPrayerId) html=renderOpenPrayer(openPrayerId);
  else if(currentView==='day') html=renderDay();
  else if(currentView==='library') html=renderLibrary();
  else if(currentView==='search') html=renderSearch();
  else if(currentView==='favorites') html=renderFavorites();
  else if(currentView==='occasions') html=renderOccasions();
  else if(currentView==='communion') html=renderCommunion();
  else if(currentView==='settings') html=renderSettings();
  else { currentView='library'; html=renderLibrary(); }
  contentArea.innerHTML = html;
  contentScroll.scrollTop = preserveScroll ? previousTop : 0;
  updateProgress();
  if(animate && !matchMedia('(prefers-reduced-motion: reduce)').matches && innerWidth > 900) {
    contentArea.animate([{opacity:.2, transform:'translateY(8px)'},{opacity:1, transform:'translateY(0)'}], {duration:180, easing:'ease-out'});
  }
}
function openPrayer(id) { previousView = currentView; openPrayerId = id; updateApp(); closeMenu(); }
function updateProgress() {
  const max = Math.max(1, contentScroll.scrollHeight - contentScroll.clientHeight);
  const pct = clamp(contentScroll.scrollTop / max, 0, 1) * 100;
  progressBar.style.width = pct + '%';
  scrollTopBtn.classList.toggle('show', contentScroll.scrollTop > 560);
}
function prayerPlainText(id) { const p=byId.get(id); return p ? `${p.title}\n\n${(p.text||[]).join('\n\n')}` : ''; }

menuBtn.addEventListener('click', openMenu);
closeMenuBtn.addEventListener('click', closeMenu);
sidebarBackdrop.addEventListener('click', closeMenu);
themeBtn.addEventListener('click', () => { isDark=!isDark; applyTheme(); });
contentScroll.addEventListener('scroll', updateProgress, {passive:true});
scrollTopBtn.addEventListener('click', () => contentScroll.scrollTo({top:0, behavior:'smooth'}));
fontDownBtn.addEventListener('click', () => { fontScale=clamp(fontScale-.06,.86,1.38); applyFont(); });
fontUpBtn.addEventListener('click', () => { fontScale=clamp(fontScale+.06,.86,1.38); applyFont(); });
focusBtn.addEventListener('click', () => { focusMode=!focusMode; applyFocus(); showToast(focusMode?'Focus mode on':'Focus mode off'); });
focusExitBtn.addEventListener('click', () => { focusMode=false; applyFocus(); });
todayBtn.addEventListener('click', () => { selectedDay=dayNames[new Date().getDay()]; selectedOffice=(new Date().getHours()<15?'Morning':'Evening'); currentView='day'; openPrayerId=null; resetSearch(); updateApp(); showToast('Opened today’s rule'); });
ruleLengthSelect.addEventListener('change', () => { ruleLength=ruleLengthSelect.value; openPrayerId=null; updateApp(); });
searchInput.addEventListener('input', () => { searchQuery=searchInput.value; openPrayerId=null; currentView='search'; updateApp({ animate:false, preserveScroll:false }); });

document.addEventListener('click', async (e) => {
  const day=e.target.closest('[data-day]');
  if(day){ selectedDay=day.dataset.day; currentView='day'; openPrayerId=null; resetSearch(); updateApp(); closeMenu(); return; }
  const office=e.target.closest('[data-office]');
  if(office){ selectedOffice=office.dataset.office; openPrayerId=null; updateApp(); return; }
  const view=e.target.closest('[data-view]');
  if(view){ currentView=view.dataset.view; openPrayerId=null; resetSearch(); updateApp(); closeMenu(); if(currentView==='search') setTimeout(()=>searchInput.focus(),160); return; }
  const open=e.target.closest('[data-open-prayer]');
  if(open){ openPrayer(open.dataset.openPrayer); return; }
  if(e.target.closest('[data-back]')){ openPrayerId=null; currentView=previousView || 'library'; updateApp({ preserveScroll:false }); if(currentView==='search') setTimeout(()=>searchInput.focus(),60); return; }
  const fav=e.target.closest('[data-fav]');
  if(fav){ const id=fav.dataset.fav; favorites.has(id) ? favorites.delete(id) : favorites.add(id); saveFavorites(); showToast(favorites.has(id)?'Added to favorites':'Removed from favorites'); updateApp({ animate:false, preserveScroll:true }); return; }
  const copy=e.target.closest('[data-copy]');
  if(copy){ try{ await navigator.clipboard.writeText(prayerPlainText(copy.dataset.copy)); showToast('Prayer copied'); } catch { showToast('Copy unavailable'); } return; }
  const share=e.target.closest('[data-share]');
  if(share){ const id=share.dataset.share; const p=byId.get(id); const text=prayerPlainText(id); if(navigator.share){ try{ await navigator.share({title:p?.title || 'Prayer', text}); } catch{} } else { try{ await navigator.clipboard.writeText(text); showToast('Prayer copied'); } catch { showToast('Share unavailable'); } } return; }
  const font=e.target.closest('[data-font]');
  if(font){ if(font.dataset.font==='up') fontScale=clamp(fontScale+.06,.86,1.38); if(font.dataset.font==='down') fontScale=clamp(fontScale-.06,.86,1.38); if(font.dataset.font==='reset') fontScale=1; applyFont(); return; }
  const cm=e.target.closest('[data-communion]');
  if(cm){ communionMode=cm.dataset.communion; localStorage.setItem(STORAGE.communion, communionMode); updateApp(); return; }
});
document.addEventListener('keydown', (e) => { if(e.key==='Escape'){ closeMenu(); if(focusMode){ focusMode=false; applyFocus(); } } if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k'){ e.preventDefault(); currentView='search'; openPrayerId=null; updateApp({animate:false}); setTimeout(()=>searchInput.focus(),50); } });
window.addEventListener('resize', () => { if(innerWidth>900) closeMenu(); updateProgress(); }, {passive:true});
init();
