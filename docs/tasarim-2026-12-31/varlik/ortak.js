// Üç yönün paylaştığı veri, izdüşüm ve ölçüm. Görünümle ilgili hiçbir şey burada durmaz.
const Q = new URLSearchParams(location.search);
const KIP = Q.get('veri') === 'seyrek' ? 'seyrek' : 'dolu';
const SIMDI = Date.parse(VERI[KIP].simdi);
const SAAT = 36e5;
const YER = {
  tahran: ['Tahran', 51.39, 35.69, 'y', 'irak-iran'], gazze: ['Gazze', 34.47, 31.5, 'y', 'levant'], hanyunus: ['Han Yunus', 34.31, 31.35, 'y', 'levant'],
  batiseria: ['Batı Şeria', 35.23, 31.95, 'y', 'levant'], doha: ['Doha', 51.53, 25.29, 'y', 'korfez'], riyad: ['Riyad', 46.72, 24.69, 'y', 'korfez'],
  hudeyde: ['Hudeyde', 42.95, 14.8, 'y', 'kizildeniz'], sana: ['Sana', 44.19, 15.37, 'y', 'kizildeniz'], hurmuz: ['Hürmüz Boğazı', 56.25, 26.5, 'y', 'korfez'],
  sur: ['Sur', 35.2, 33.27, 'y', 'levant'], elhalil: ['El Halil', 35.1, 31.53, 'y', 'levant'],
  israil: ['İsrail', 34.95, 30.6, 'u', 'levant'], iran: ['İran', 55.2, 32.9, 'u', 'irak-iran'], lubnan: ['Lübnan', 35.86, 33.95, 'u', 'levant'],
  katar: ['Katar', 51.2, 25.35, 'u', 'korfez'], suudi: ['Suudi Arabistan', 44.4, 23.2, 'u', 'korfez'], yemen: ['Yemen', 47.8, 15.7, 'u', 'kizildeniz'],
  urdun: ['Ürdün', 36.9, 30.9, 'u', 'levant'], bahreyn: ['Bahreyn', 50.55, 26.05, 'u', 'korfez']
};
const ALAN = [
  { id: 'levant', ad: 'Levant', yerde: 'Levant’ta' }, { id: 'irak-iran', ad: 'Irak ve İran', yerde: 'İran’da' },
  { id: 'korfez', ad: 'Körfez', yerde: 'Körfez’de' }, { id: 'kizildeniz', ad: 'Kızıldeniz ve Yemen', yerde: 'Yemen’de' }
];
const SEV = { 0: 'Haber', 3: 'Olay', 4: 'Kritik', 5: 'Çok ağır' };
const SEVIYE = ['', 'Düşük', 'Kontrol altında', 'Gerilim', 'Yüksek risk', 'Kritik alarm'];
const H = VERI[KIP].h.map((h) => ({ ...h, z: Date.parse(h.t), s: h.s || 0, yer: { id: h.y, ad: YER[h.y][0], x: YER[h.y][1], lat: YER[h.y][2], tur: YER[h.y][3], alan: YER[h.y][4] } }));
const kaynaklar = (h) => (h.c ? [...new Set(H.filter((x) => x.c === h.c).map((x) => x.k))] : [h.k]);
const yerler = (liste = H) => { const m = new Map(); for (const h of liste) (m.get(h.y) || m.set(h.y, []).get(h.y)).push(h); return m; };
const kacis = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const TZ = { timeZone: 'Europe/Istanbul' };
const fSaat = (z) => new Date(z).toLocaleTimeString('tr-TR', { ...TZ, hour: '2-digit', minute: '2-digit' });
const fGun = (z) => new Date(z).toLocaleDateString('tr-TR', { ...TZ, day: 'numeric', month: 'long' });
const fGunK = (z) => new Date(z).toLocaleDateString('tr-TR', { ...TZ, day: 'numeric', month: 'short' });
const fAn = (z) => (fGun(z) === fGun(SIMDI) ? fSaat(z) : `${fGunK(z)} ${fSaat(z)}`);
const once = (z, t = SIMDI) => { const d = Math.round((t - z) / 6e4); return d < 1 ? 'şimdi' : d < 60 ? `${d} dk önce` : d < 1440 ? `${Math.floor(d / 60)} sa önce` : `${Math.floor(d / 1440)} gün önce`; };

// backend/src/services/threat.service.ts ile aynı eşikler
function durum(t = SIMDI) {
  const n = (a, b, s) => H.filter((h) => h.s >= s && h.z > t - a * SAAT && h.z <= t - b * SAAT).length;
  const k1 = n(1, 0, 4), k24 = n(24, 0, 4), o24 = n(24, 0, 3), s6 = n(6, 0, 3), o6 = n(12, 6, 3);
  const seviye = k1 > 10 ? 5 : k1 > 5 ? 4 : k1 > 2 || k24 > 8 ? 3 : k1 > 0 || k24 > 2 ? 2 : 1;
  const egilim = s6 > o6 * 1.5 && s6 >= 4 ? 'Sıklaşıyor' : s6 < o6 * 0.5 && o6 >= 4 ? 'Seyrekleşiyor' : 'Yatay';
  const son = H.filter((h) => h.s >= 4 && h.z > t - 24 * SAAT && h.z <= t);
  const say = {}; son.forEach((h) => (say[h.yer.alan] = (say[h.yer.alan] || 0) + 1));
  const [en] = Object.entries(say).sort((a, b) => b[1] - a[1]);
  const alan = en && ALAN.find((a) => a.id === en[0]);
  const cok = new Set(H.filter((h) => h.c && kaynaklar(h).length > 1).map((h) => h.c)).size;
  const cumle = !k24 ? 'Son 24 saatte kritik olay bildirilmedi' : k24 === 1 ? `Son 24 saatte tek kritik olay, ${alan.yerde}` : `Son 24 saatte ${k24} kritik olay, ${en[1] === k24 ? 'hepsi' : 'çoğu'} ${alan.yerde}`;
  return { seviye, ad: SEVIYE[seviye], k1, k24, o24, s6, o6, egilim, cumle, cok,
    neden: [k24 ? `Son 24 saatte ${k24} kritik olay` : 'Son 24 saatte kritik olay yok', `Son 6 saatte ${s6} olay, önceki 6 saatte ${o6}`, cok ? `${cok} gelişme birden fazla bağımsız kaynakta` : 'Birden fazla kaynakta geçen gelişme yok'] };
}
const OZET = KIP === 'dolu' ? {
  alt: [['Son 6 saat', ['Katar’a ait bir sıvı gaz gemisi Körfez’de kimliği belirsiz cisimlerle vuruldu; Doha saldırıyı kınadı.', 'İran heyeti Doha’da. Tahran bir yandan “niyetimiz yok” derken arabulucular görüşmenin sürdüğünü bildiriyor.', 'Gazze’de İsrail saldırılarında biri çocuk dokuz kişinin öldürüldüğü bildirildi.']],
    ['Kritik gelişme', ['ABD’nin İran’ın nükleer programına yönelik saldırıya hazır olduğu açıklaması.', 'İsrail topçusu Lübnan’ın güneyindeki beldeleri vurdu.']], ['Eğilim', ['Olay sayısı yatay. Haberlerin ağırlığı İran’da, sahadaki ölümler Gazze ve Batı Şeria’da.']]]
} : { alt: [['Son 6 saat', ['İran basını, Hürmüz’deki saldırıların ardından yeni bir savaş olasılığını tartışıyor.']], ['Kritik gelişme', ['Son 24 saatte iki haber İran’ın nükleer tutumunu konu alıyor; sahada bildirilen saldırı yok.']], ['Eğilim', ['Sakin. Önceki güne göre belirgin değişim yok.']]] };
const TESIS = [['Natanz', 51.7227, 33.7215], ['Fordo', 50.9992, 34.8847], ['Buşehr', 50.8385, 28.9684], ['Arak', 49.2225, 34.1406], ['Dimona', 35.1414, 31.0025], ['Soreq', 34.7711, 31.8122]];
const HAVA = [['S-300, Tahran', 51.3, 35.7, 200], ['S-300, İsfahan', 51.5, 32.6, 200], ['S-300, Buşehr', 50.9, 28.9, 150], ['Iron Dome, kuzey', 35, 32.8, 70], ['Iron Dome, güney', 34.5, 31.2, 70]];
const ULKE = [['Türkiye', 34, 39.1], ['Suriye', 38.6, 35.1], ['Irak', 43.2, 33], ['İran', 55.2, 32.9], ['Suudi Arabistan', 44.4, 23.2], ['Mısır', 29.6, 26.8], ['Sudan', 31, 17.6], ['Yemen', 47.8, 15.7], ['Umman', 56.4, 21], ['BAE', 54.2, 23.7], ['Ürdün', 36.9, 30.9], ['Türkmenistan', 58.6, 39.4], ['Afganistan', 65.2, 33.6], ['Pakistan', 65.4, 28.2], ['Eritre', 38.7, 15.4], ['Etiyopya', 39.4, 12], ['Libya', 23.4, 27.4], ['Azerbaycan', 47.7, 40.4], ['Kuveyt', 47.6, 29.35]];
const SU = [['Akdeniz', 29.5, 34], ['Kızıldeniz', 37.9, 21.2], ['Basra Körfezi', 50.6, 27.6], ['Umman Denizi', 61.2, 23.4], ['Hazar Denizi', 51.2, 39.3], ['Aden Körfezi', 48, 12.6], ['Karadeniz', 34.5, 43]];
const KENT = [['Ankara', 32.86, 39.93, 2], ['Kahire', 31.24, 30.04, 1], ['Şam', 36.29, 33.51, 1], ['Beyrut', 35.5, 33.89, 2], ['Bağdat', 44.37, 33.32, 1], ['Basra', 47.78, 30.51, 2], ['Musul', 43.13, 36.34, 2], ['Erbil', 44.01, 36.19, 3], ['Tebriz', 46.29, 38.08, 2], ['İsfahan', 51.67, 32.65, 2], ['Şiraz', 52.53, 29.61, 2], ['Meşhed', 59.6, 36.3, 2], ['Bender Abbas', 56.27, 27.19, 3], ['Dubai', 55.27, 25.2, 1], ['Maskat', 58.4, 23.59, 2], ['Aden', 45.03, 12.79, 2], ['Cidde', 39.19, 21.49, 2], ['Mekke', 39.83, 21.39, 3], ['Riyad', 46.72, 24.69, 1], ['Doha', 51.53, 25.29, 2], ['Amman', 35.93, 31.95, 2], ['Kudüs', 35.21, 31.77, 2], ['Tel Aviv', 34.78, 32.09, 3], ['Halep', 37.16, 36.2, 2], ['Marib', 45.32, 15.46, 3], ['Port Sudan', 37.22, 19.62, 3], ['Ahvaz', 48.67, 31.32, 3], ['Zahidan', 60.86, 29.5, 3], ['Kuveyt', 47.98, 29.38, 2], ['Sana', 44.19, 15.37, 2]];
const BOLGE = { hepsi: ['Tüm bölge', 33.5, 58.5, 12.6, 38.6], iran: ['İran–İsrail', 33.8, 57, 25.5, 37.5], kizil: ['Kızıldeniz', 36, 50, 12, 22.5], suriye: ['Suriye', 34, 43, 31, 37.4] };

const my = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
const SAKIN = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Kendi altlığını çizen küçük harita: kabartma görüntüsü + vektör + her karede yeniden yerleşen işaret katmanı. */
class Harita {
  constructor(el, { raster, vektor = '', bos, ciz, enAz = 14, enCok = 150 }) {
    Object.assign(this, { el, bos, cizKanca: ciz, enAz, enCok, ox: 0, oy: 0, k: 20 });
    el.innerHTML = `${raster ? `<img class="h-ras" src="${raster}" alt="" draggable="false">` : ''}<canvas class="h-alan" aria-hidden="true"></canvas><svg class="h-vek" aria-hidden="true"><g>${vektor}</g></svg><div class="h-ust"></div>`;
    [this.ras, this.alan, this.vek, this.ust] = ['.h-ras', '.h-alan', '.h-vek g', '.h-ust'].map((s) => el.querySelector(s));
    let b = null;
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button,a,[data-panel]')) return; b = [e.clientX, e.clientY, this.ox, this.oy]; el.setPointerCapture(e.pointerId); this.dur(); });
    el.addEventListener('pointermove', (e) => { if (!b) return; this.ox = b[2] + e.clientX - b[0]; this.oy = b[3] + e.clientY - b[1]; this.ciz(); });
    const birak = () => (b = null); el.addEventListener('pointerup', birak); el.addEventListener('pointercancel', birak);
    el.addEventListener('wheel', (e) => { if (e.target.closest('[data-panel]')) return; e.preventDefault(); this.dur(); const r = el.getBoundingClientRect(); this.yakin(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    new ResizeObserver(() => { if (this.son) this.git(...this.son, 0); }).observe(el);
  }
  get w() { return this.el.clientWidth; } get h() { return this.el.clientHeight; }
  px(lon, lat) { return [this.ox + lon * this.k, this.oy - my(lat) * this.k]; }
  dur() { cancelAnimationFrame(this.anim); this.son = null; }
  yakin(c, x = this.w / 2, y = this.h / 2) { const k = Math.min(this.enCok, Math.max(this.enAz, this.k * c)); this.ox = x - ((x - this.ox) * k) / this.k; this.oy = y - ((y - this.oy) * k) / this.k; this.k = k; this.ciz(); }
  /** [b,d,g,k] sınırını, verilen boşlukların bıraktığı alana sığdırır. */
  sigdir([b, d, g, u], bos = this.bos(), ms = 0) {
    const W = this.w - bos.l - bos.r, Y = this.h - bos.t - bos.b;
    const k = Math.min(this.enCok, W / (d - b), Y / (my(u) - my(g)));
    this.git((b + d) / 2, (my(u) + my(g)) / 2, k, bos, ms);
  }
  git(cx, cy, k, bos, ms = 600) {
    cancelAnimationFrame(this.anim); this.son = [cx, cy, k, bos];
    const hx = bos.l + (this.w - bos.l - bos.r) / 2 - cx * k, hy = bos.t + (this.h - bos.t - bos.b) / 2 + cy * k;
    const a = [this.ox, this.oy, this.k], mx = this.w / 2, mh = this.h / 2;
    if (!ms || SAKIN) { [this.ox, this.oy, this.k] = [hx, hy, k]; return this.ciz(); }
    const m0 = [(mx - a[0]) / a[2], (mh - a[1]) / a[2]], m1 = [(mx - hx) / k, (mh - hy) / k], t0 = performance.now();
    const ad = (t) => { const p = Math.min(1, (t - t0) / ms), e = 1 - (1 - p) ** 3; this.k = a[2] * (k / a[2]) ** e;
      const u = a[2] === k ? e : (1 / a[2] - 1 / this.k) / (1 / a[2] - 1 / k);
      this.ox = mx - (m0[0] + (m1[0] - m0[0]) * u) * this.k; this.oy = mh - (m0[1] + (m1[1] - m0[1]) * u) * this.k; this.ciz(); if (p < 1) this.anim = requestAnimationFrame(ad); };
    this.anim = requestAnimationFrame(ad);
  }
  ciz() {
    const [rx, ry, rw, rh] = GEO.raster, k = this.k;
    if (this.ras) this.ras.style.cssText = `width:${rw * 40}px;height:${rh * 40}px;transform:translate(${this.ox + rx * k}px,${this.oy + ry * k}px) scale(${k / 40})`;
    this.vek.setAttribute('transform', `translate(${this.ox} ${this.oy}) scale(${k})`);
    this.cizKanca(this);
  }
}

/** Etiketleri önceliğe göre yerleştirir; yer bulamayan etiket çizilmez, işaretin üstüne binmez. */
function etiketle(adaylar, engeller, w, h) {
  const kutu = engeller.map((e) => [...e]), son = [];
  const carp = (a) => kutu.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  for (const a of adaylar.sort((p, q) => p.o - q.o)) {
    for (const [dx, dy] of a.yon) {
      const x0 = a.x + dx - (dx > 0 ? 0 : dx < 0 ? a.w : a.w / 2), y0 = a.y + dy - a.h / 2, r = [x0 - 3, y0 - 1, x0 + a.w + 3, y0 + a.h + 1];
      if (r[0] < 2 || r[1] < 2 || r[2] > w - 2 || r[3] > h - 2 || carp(r)) continue;
      kutu.push(r); son.push({ ...a, x0, y0 }); break;
    }
  }
  return son;
}
const tuval = document.createElement('canvas').getContext('2d');
const olc = (m, yazi, aralik = 0) => { tuval.font = yazi; return tuval.measureText(m).width + m.length * aralik; };
/** Bir öğenin haritaya göre kutusu (paneller etiketlere engel olur). */
const kutuOl = (el, h) => { if (!el || !el.offsetParent && getComputedStyle(el).position !== 'fixed') return null; const a = el.getBoundingClientRect(), b = h.el.getBoundingClientRect(); return [a.left - b.left - 6, a.top - b.top - 6, a.right - b.left + 6, a.bottom - b.top + 6]; };
const vektorKatman = () => `<path class="v-gol" d="${GEO.gol}"/><path class="v-nehir" d="${GEO.nehir}"/>${GEO.sinir.map((s) => `<path class="v-sinir${s.t ? ' v-tartisma' : ''}" d="${s.d}"/>`).join('')}`;
const ikon = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IK = { ara: ikon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'), geri: ikon('<path d="m15 18-6-6 6-6"/>'), kapat: ikon('<path d="M18 6 6 18M6 6l12 12"/>'), dis: ikon('<path d="M7 17 17 7M8 7h9v9"/>'), oynat: ikon('<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>'), dur: ikon('<path d="M8 5v14M16 5v14"/>'), kagit: ikon('<path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6"/>'), arti: ikon('<path d="M12 5v14M5 12h14"/>'), eksi: ikon('<path d="M5 12h14"/>'), tesis: ikon('<circle cx="12" cy="12" r="2"/><path d="M12 3a9 9 0 0 1 7.8 4.5L14 11M3 13.500a9 9 0 0 0 5.500 6.800L11 14M20.900 13a9 9 0 0 1-5.300 7.300L13 14"/>'), menzil: ikon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>') };
// Seçici (index.html) içindeyken tuşları üst sayfaya ilet
addEventListener('keydown', (e) => { if (parent !== window && !/INPUT|TEXTAREA/.test(e.target.tagName) && !e.metaKey && !e.ctrlKey && !e.altKey) parent.postMessage({ tus: e.key }, '*'); });
