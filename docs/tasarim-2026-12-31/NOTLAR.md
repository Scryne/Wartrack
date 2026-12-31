# Wartrack yön çalışması, 2026-12-31

`index.html` tarayıcıda doğrudan açılır. Tuşlar: 1, 2, 3 yön değiştirir, R baştan yükler. Tek yön: `a-kabartma.html`,
`b-es-yogunluk.html`, `c-nobet.html`; sona `?veri=seyrek` sakin günü, `?yer=hurmuz` açık dosyayı gösterir. Üretim koduna
bağlı değildir; yön kilitlenince bu klasör silinebilir.

| Yön | Fikir | İmza | Bedeli |
|---|---|---|---|
| A Kabartma | Gerçek arazi üstünde sayılabilir olaylar | Boncuk sütunu: her haber bir boncuk, sütun yerin kendisi, tıklayınca başlıklara açılır | Levant'ta sütunlar sıkışır; haber sayısı üç katına çıkarsa sütun yetmez |
| B Eş yoğunluk | Basınç haritası gibi okunan gündem | Haber listesini kaydırınca harita o saate geri sarar | Tek olay geri planda; sıcak renk "çok haber" demek, "çok tehlike" sanılabilir |
| C Nöbet çizelgesi | Tek harita yerine dört cephe, yan yana | "Son bakışınız" çizgisi ve her cephenin kendi ölçeği | Bölgeler arası uzaklık görünmez; sakin saatte sütunlar boş kalır; telefonda tek cephe |

Yer kesinliği: haberlerin bir kısmı yalnız ülkeyi söylüyor. A bunları sütun değil ülke tepsisi, B yayvan alan, C taranmış
ülke olarak gösterir. Hiçbiri ülke merkezine sahte nokta koymaz.

## Referanslar

| Kaynak | Alınan | Alınmayan |
|---|---|---|
| [Bellingcat TimeMap](https://ukraine.bellingcat.com/) | Olay, zaman ve kaynak listesinin birlikte açılması | Siyah kutular, tek çizgiye yığılmış zaman |
| [Airwars](https://airwars.org/conflict/israel-and-gaza-2023/) | Konum kesinliğini açıkça göstermek | Katalog düzeni |
| [World Monitor](https://worldmonitor.app/dashboard) | Tazelik ve kaynak sayısı | Panel duvarı, her yerde mono yazı |
| [USGS](https://earthquake.usgs.gov/earthquakes/map/) | Liste ile haritanın eşliği | Varsayılan altlık |
| [Windy](https://www.windy.com/), [nullschool](https://earth.nullschool.net/) | Sürekli alan ve zamanda gezinme (B) | Gökkuşağı rampası, parçacık |
| [GPSJam](https://gpsjam.org/) | Nokta yerine alan yoğunluğu | Altıgen ızgara |
| [Tzofar](https://www.tzevaadom.co.il/en/), [ACLED](https://acleddata.com/iran-crisis-live), [CBS](https://www.cbsnews.com/news/map-iran-strike-locations) | Kaçınılacaklar | Çakışan etiket, patlama ikonu |

## İşlevlerin yeri

"Var" prototipte çalışır; "yer" yalnız konumu kararlaştırılmıştır, prototipte yoktur.

| İşlev | A | B | C |
|---|---|---|---|
| Harita, yakınlaşma | Var | Var | Var: kulvar haritaları (serbest gezinme yer: dosya haritası) |
| Bölge kadrajı | Var, üstte | Yer: harita altı düğmeler | Kulvarlar ve telefon sekmeleri |
| Haber noktaları, açılır ayrıntı | Var | Var | Var |
| Menzil ve tesis katmanları | Var | Menzil var, tesis yer | Yer: dosya haritası |
| Yoğunluk katmanı | Yer: katman düğmesi | Haritanın kendisi | Yer: dosya haritası |
| Elle işaret ve çizim | Yer: sağ araç çubuğu | Yer: harita altı düğmeler | Yer: dosya haritası araçları |
| Kategori süzme ve haber sekmeleri | Şiddet süzgeci var; kategoriler yer: aynı satır | Aynı | Yer: arama yanı |
| Yalnız bölge, elle tarama | Yer: arama satırı, tazelik hapı | Aynı | Kulvar; tazelik satırı |
| Seviye, eğilim | Var | Var | Var |
| Seviye neden N, 1 sa/24 sa sayıları, güven | Var; güven yer: gerekçe listesi | Yer: seviye işaretine basınca | Yer: seviye kartına basınca |
| Arama, haber listesi, kaynak bağlantısı | Var | Var | Var |
| Kaydet, güvenilirlik gerekçesi, izlenen kelime | Yer: haber satırı | Yer: haber satırı | Yer: kart altı |
| Kritik olaylar, teyit kümesi | Var | Var | Var |
| Okundu say, okunmamış | Yer: listenin başı | Yer: listenin başı | Var: son bakış çizgisi |
| Çelişki uyarısı | Yer: teyit kartı | Yer: teyit kartı | Yer: teyit kartı |
| Durum özeti | Var; yeniden yaz ve indir yer: özetin altı | Aynı | Aynı |
| Son özetler | Yer: özet sayfası | Aynı | Aynı |
| Zaman aralığı | Var, sürüklenir | Var, sürüklenir ve oynatılır | Var: dikey akış; 7 gün yer: sayfa sonu |
| Canlı yayın | Yer: haber sayfasında sekme | Yer: haber sütununda sekme | Yer: beşinci dar kulvar |
| Tarama tazeliği, kaynak sayısı | Var | Var | Var |
| Bağlantı kopması, bayat veri, bildirim, onay | Yer: tazelik hapı ve üst şerit | Yer: üst satır | Yer: başlık satırı |
| Ayarlar, erişim anahtarı, ses, tema, Ctrl+K | Yer: Wartrack adına basınca menü | Aynı | Aynı |
| İkinci tema | Yer: gece kabartması | Yer: açık zemin rampası | Yer: koyu yeşil zemin |

## Veri ve altlık

Haberler 2026-11-01 tarihli gerçek akıştan alınan, herkese açık RSS başlıkları (kaynak ve bağlantısıyla). Türkçe satırlar ve
durum özeti prototip için elle yazılmış örnek metindir; olay kümeleri elle eşlendi, yanlış yerleştirilen birkaç haber elden
geçti. "3 dk önce", "14/15 kaynak" ve son bakış saati örnektir. Seviye, üründeki eşiklerle hesaplanır.

Sınırlar Natural Earth (kamu malı), tartışmalı olanlar kesikli. Yükseklik AWS Terrain Tiles (SRTM, ETOPO1 ve diğerleri),
gölgeleme bu çalışmada üretildi. Yazı tipleri Alegreya Sans, Alegreya, Schibsted Grotesk, Onest, Literata (hepsi OFL).
