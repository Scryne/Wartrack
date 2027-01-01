# DURUM — Wartrack

> Envanter, sertifika değil. Son ölçüm: 2026-12-31.

**Tek cümle:** Uçtan uca çalışıyor. 15 kaynaktan haber toplanıyor, bölgeye bağlanıp olaya çevriliyor,
tehdit seviyesi gerekçesiyle hesaplanıyor, haberler yerel modelle Türkçe özetleniyor ve durum özeti
üretiliyor; testler, lint, tip denetimi ve axe-core yeşil.

## Ön yüz sıfırdan (2026-12-31)

- **Yeni arayüz:** kabartma harita, her yerde haberlerin üst üste yığıldığı karotlar, tek konsol, okuma kâğıdı. Kurallar
  [`DESIGN.md`](DESIGN.md). Eski 20 işlevin hepsi taşındı ve çalışan uygulamada denendi.
- **Haber yeri düzeltildi:** kişi adları ve demeç veren ülkeler artık olayın yeri sayılmıyor (`12522b6`).
- **Ölçüm:** arka uç 389, ön yüz 141 test; axe-core 40 durumda 0; `pnpm audit` 0; 20 Mbit bağlantıda ekran 0,9 sn'de tamam (1440).
- **Kritik olay kuralı:** bülten, fotoğraf dosyası ve geçmişi anlatan başlıklar kritik sayılmıyor; eski kayıtların puanı değişmedi.
- **README kareleri** yeni arayüzden.
- Ayrıntı: [`docs/denetim-2026-12-30.md`](docs/denetim-2026-12-30.md), ikinci tur.

## Tam denetim ve yeni arayüz (2026-12-30)

- **Arayüz baştan tasarlandı** (harita masası, olay şeridi, açık ve koyu tema, telefon düzeni). Var olan 20 özellik
  tek tek doğrulandı. Bu tasarım 2026-12-31'de bırakıldı.
- **51 bulgu kapandı** (arka uç 30, ön yüz 21): [`docs/denetim-2026-12-30.md`](docs/denetim-2026-12-30.md).
  En önemlileri: `nuclear` geçen her haber en ağır olay sayılıyordu; kaydedilen haberler 7 günde siliniyordu; tek
  kaynaklı küme "doğrulanmış" görünüyordu; kopmadan sonra pano eski veride kalıyordu; seviye artış sesi hiç çalmıyordu.
- **Ölçüm:** backend 335, frontend 112 test; `pnpm audit` 0; Lighthouse erişilebilirlik 100; LCP 0,47 sn, CLS 0,05.
- **Önceki turda görülmeyenler görüldü:** gerçek kopmada bağlantı şeridi ve yerel modelle özet üretimi.
- **Var olan kayıtlar:** şiddet kuralı yeni haberlerde geçerli. Eski olayların puanı geriye dönük değişmedi.

**Dışarıya bağlı:** ISW akışı bu turda yanıt vermedi (pano "14/15 kaynak" yazar). Uygulama kendini dürüstçe tanıtır,
tarayıcı kimliğine bürünmez; ISW bu kimliği kabul etmiyorsa akış ancak kaynağın izniyle ya da başka adresle döner.

## Bitirme denetimi (2026-11-13)

- **Ölçüm:** frontend 57 test, backend 260 test geçti; tsc ve eslint 0; `pnpm audit` 0 (`28a9ada`: vitest 4, qs,
  minimatch). CI'ın son koşusu yeşil, açık PR yok.
- **Gezi:** veritabanının kopyasıyla, zamanlanmış çekim kapalıyken (`DISABLE_SCHEDULED_FETCH=1`). Pano
  390/768/1280/1440 × koyu ve açık temada 0 taşma, 0 konsol hatası. Ayarlar paneli (390/1440), Ctrl+K paleti ve
  anahtarsız açılış ("ANAHTAR GEREKLİ") görüldü.
- **Bulunan → düzeltilen:** 390'da İran–İsrail kadrajı İsrail ve Levant'ı sol kenarın dışında bırakıyordu (sabit
  merkez + zoom). Bölgeler artık sınır kutusuna sığdırılıyor (`7050541`); üç bölge 390 ve 1440'ta gözle doğrulandı.
- **Kareler:** `_portfolyo/ekranlar/Wartrack/2026-11/` kapak.png (960×600 @3) ve pano.png (1440×900 @2). Canlı
  yayın paneli karede boş: üçüncü taraf yayın görüntüsü kareye alınmadı.
- **Görülmedi:** yeniden bağlanma şeridinin gerçek kopmada görünüşü ve yerel modelle özet üretimi (bu turda
  LLM çağrısı yapılmadı).

## Ne çalışıyor (ölçüldü)

- **Testler:** backend 242 (23 dosya), frontend 54. Testler geçici bir veritabanı ve geçici yedek
  dizini kullanır; `test/isolation.test.ts` bunun bozulmasını yakalar.
- **CI:** yeşil. 2026-08-22'den beri kırmızıydı (Linux'ta yol ayırıcısı, ağa çıkan test, zamanlamaya
  bağlı test); 2026-09-26'da düzeltildi, Node 22 ve güncel action sürümlerine taşındı.
- **Toplama:** 15/15 kaynak, bir turda ~430 haber, ~25 sn. Bölgeye bağlanan haberler olaya dönüşür.
- **Yerel AI:** Ollama `gemma3:4b`, RTX 4060'ta haber başına ~2 sn, durum özeti ~15 sn.
- **Lighthouse (üretim derlemesi, masaüstü):** performans 86–92 (en büyük boyama harita karosu, dış
  sunucu gecikmesine bağlı), erişilebilirlik 97, en iyi uygulamalar 96, CLS 0,02.

## Bu denetimde bulunan ve kapatılanlar

| Bulgu | Etki | Düzeltme |
|---|---|---|
| Testler `.env`'deki canlı `wartracker.db`'yi açıp `DELETE FROM` çalıştırıyordu | Her test koşusu gerçek haber ve olayları siliyordu | Vitest ortamı geçici DB ve yedek dizinine yönlendirildi; koruma testi eklendi |
| API testleri gerçek `backups/` dizinine yedek yazıyordu | Rotasyon operatörün yedeklerini budayabiliyordu (tek gerçek yedek bir koşu uzaklıktaydı) | Aynı izolasyon; `backups/` depodan çıkarıldı |
| Her yedeğin yanında `-wal/-shm` artığı kalıyordu | Rotasyonun silmediği birikim, depoya işlenen dosyalar | Anlık görüntü `journal_mode=DELETE` tek dosya; eski artıklar temizleniyor |
| SSRF denetimi ve istek adı iki kez çözüyordu | Yavaş DNS'te libuv havuzu doldu, 15 kaynağın hiçbiri çekilemedi; denetim ile bağlantı arasında DNS rebinding açığı | `undici` Agent + bağlantı anında adres denetleyen `guardedLookup` (tek sorgu, açık kapandı) |
| Olaylar haberin okunduğu anla tarihleniyordu | Bir ay kapalı kalan pano ilk turda eski haberleri "son 1 saat" sayıp 5 · KRİTİK gösterdi | Olay zamanı = haberin yayın zamanı (şimdiden ileri olamaz) |
| Kural tabanlı yedek 5 kalıp cümleyi "AI özeti" diye yazıyordu | Bilim haberinin altında "bölgesel güvenlik ortamı dalgalı" | Model yoksa özet yazılmıyor; mevcut kalıp cümleler göçle silindi |
| Durum özetinin "Kritik gelişme / Trend" bölümleri modelin yorumuydu | Kayıtlı 5/5 olayın yanında "kritik olay yok" | Bu iki bölüm ölçümden; model yalnız özet maddelerini yazar |
| CARTO haritası artık anahtar istiyor | Harita boştu ("API KEY REQUIRED") | Esri World Dark Gray (anahtarsız), atıf görünür |
| 8 canlı yayından 4'ü ölü, 2'si yanlış etiketli | Varsayılan yayın açılmıyordu | Kanal bazlı gömme, güncel kimlikler, `youtube-nocookie.com` |
| Üç ayrı tehdit hesabı ve üç ayrı etiket takımı | Başlık "5", panel "0 kritik olay" | Tek kaynak: sunucudaki açıklanabilir analiz |
| Anahtar kelimeyle şiddet: "camel race intercepted" = füze olayı | Yanlış kritik olaylar | Olay yalnız bölgeye bağlanan haberden; "intercept" yalnız mühimmatla birlikte |
| Jerusalem Post yerel saati "GMT" diye yayınlıyor | Haberler 2-3 saat ileri tarihli, akışın tepesine yapışıyordu | Yayın zamanı şimdiden ileri olamaz |

Arayüz: emoji ikonlar lucide'e, ham renkler token'a taşındı; `--accent` hiç tanımlı değildi (Kaydet
düğmesi görünmüyordu); ayarlar erişilebilir diyalog oldu; boş/hata durumları ayrıldı; mobil düzen
kaydırılabilir hale geldi.

## 2026-10-31: konu süzgeci ve yer adları

- **Konu süzgeci:** bölgeye yerleşen her habere TypeSafe ile "çatışma/güvenlik mi" sorulur (eşik 0,35). 83 + 50
  bağımsız haberde 0 yanlış kabul, 1 kaçırma; canlı veride 192 bölge haberinin 105'i konu dışı çıktı, onlardan
  çıkmış 15 olay kaldırıldı. Ayrıntı: [`docs/konu-suzgeci.md`](docs/konu-suzgeci.md).
- **Gazetteer:** kelime sınırıyla eşleşir (Tirana artık İran değil, woman Oman değil), "strait" her boğazı Hürmüz'e
  koymaz, şehir ülkeden önce gelir; Batı Şeria, Yemen, Körfez, Irak yerleri eklendi.
- **Yer adları:** özetleyiciye haberdeki yerlerin Türkçe yazımı verilir, özet TypeSafe ile kaynağa karşı denetlenir.
  Sözlüksüz 60 özette 11 şüpheli (Humus, Tahir, Mekke…), sözlükle 4, kaba yer hatası 0. Ayrıntı:
  [`docs/yer-adi-denetimi.md`](docs/yer-adi-denetimi.md).
- Testler: backend 257.

## Bilinen sınırlar

- **ISW akışı** 2027-01-01 itibarıyla otomatik okumayı reddediyor (HTTP 403). Engel dolanılmaz; kaynak "sessiz" görünür.
- **Yerel model kapalıysa** haberler özetsiz kalır, durum özeti sayımdan yazılır; Ayarlar > Genel bunu söyler.
- **Konu süzgeci anahtar ister** (`TYPESAFE_API_KEY`, yalnız arka uçta). Yoksa uygulama eski davranışa döner:
  bölgeye yerleşen her haber bölge sayılır.
- **4B yerel model** zaman zaman cümleyi yanlış çeviriyor ya da küçük ayrıntı ekliyor; denetim yalnız yerleri,
  dili ve yorum cümlesini yakalar. Bu yüzden metin "Makine özeti" etiketiyle, özgün başlığın altında durur.
- **Canlı yayın kimlikleri eskir.** Al Jazeera EN ve DW kanal bazlı gömme ile kendini günceller;
  diğerleri sabit kimliktir, "YouTube'da aç" bağlantısı her zaman kanalın canlı sayfasına gider.
- **Tek operatör, tek düğüm.** SQLite (WAL) tek yazıcıdır; çok kullanıcılı kurulum için tasarlanmadı.

## Yerel çalıştırma notu

`BRIEF_MODEL_ENABLED=1` ve çalışan bir Ollama (`ollama pull gemma3:4b`) durum özetini modelle üretir;
yoksa aynı özet sayımlardan kurulur. Dışarı mesaj gönderen bir kanal yok.
