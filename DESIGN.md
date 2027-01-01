---
version: alpha
name: Wartrack
description: Bölgesel haberleri kabartma harita üzerinde karot yığınlarıyla gösteren tek operatörlük izleme panosu.
colors:
  light:
    paper: "#fbfcfa"
    well: "#eaefec"
    hover: "#eef3f0"
    line: "#dbe3df"
    ink: "#17282f"
    ink-2: "#55656a"
    deep: "#123646"
    deep-2: "#1c4a5c"
    deep-line: "#34647a"
    deep-ink: "#ffffff"
    deep-ink-2: "#b4cdd6"
    pick: "#123646"
    pick-ink: "#ffffff"
    news: "#4a6975"
    event: "#d9920d"
    critical: "#cf4f14"
    grave: "#9c0f2c"
    frame: "#fbfcfa"
    event-text: "#855800"
    critical-text: "#a53a06"
    grave-text: "#9c0f2c"
    critical-wash: "#fbeee6"
    grave-wash: "#f9e7ea"
    ok: "#1d6a49"
    bad: "#a5102f"
    focus: "#14708f"
    map-land: "#54483f"
    map-halo: "#ebe5d3"
    map-sea: "#e4f2f3"
    map-sea-halo: "#2b6077"
    map-city: "#3c342d"
    border: "#6b5b52"
    river: "#6fa4b0"
    lit: "#123646"
  dark:
    paper: "#15232a"
    well: "#21333b"
    hover: "#1c2d35"
    line: "#2f434c"
    ink: "#e9efec"
    ink-2: "#a3b4b7"
    deep: "#0c2a37"
    deep-2: "#174353"
    deep-line: "#2d596b"
    deep-ink: "#f3f7f6"
    deep-ink-2: "#a5c1cb"
    pick: "#d5e4e6"
    pick-ink: "#0c2a37"
    news: "#7d9ca8"
    event: "#e3a32a"
    critical: "#e8703a"
    grave: "#dd4461"
    frame: "#d5e4e6"
    event-text: "#f0bb52"
    critical-text: "#f79468"
    grave-text: "#ff93a6"
    critical-wash: "#33261f"
    grave-wash: "#38202a"
    ok: "#7ccba4"
    bad: "#ff93a6"
    focus: "#6fc3de"
    map-land: "#b9b7a8"
    map-halo: "#131f1e"
    map-sea: "#7fa9b8"
    map-sea-halo: "#07151d"
    map-city: "#cfd6d1"
    border: "#a59a88"
    river: "#2f6071"
    lit: "#cfe3e6"
typography:
  headline: { fontFamily: Alegreya Sans, fontSize: 30px, fontWeight: 800, lineHeight: 1.07, letterSpacing: -0.01em }
  figure: { fontFamily: Alegreya Sans, fontSize: 34px, fontWeight: 800, lineHeight: 1.05, letterSpacing: -0.02em }
  title: { fontFamily: Alegreya Sans, fontSize: 17px, fontWeight: 700, lineHeight: 1.28 }
  body: { fontFamily: Alegreya Sans, fontSize: 17px, fontWeight: 500, lineHeight: 1.28 }
  meta: { fontFamily: Alegreya Sans, fontSize: 15px, fontWeight: 500, lineHeight: 1.3 }
  sea: { fontFamily: Alegreya, fontSize: 17px, fontWeight: 500, lineHeight: 1.2 }
rounded:
  sheet: 20px
  box: 12px
  ctl: 10px
spacing:
  edge: 24px
  edge-narrow: 16px
  sheet-w: 408px
  card-w: 392px
---

## Overview

Wartrack tek bir kişinin baktığı bir izleme masasıdır. Kişi şunu sorar: şu an durum ne, nerede yoğunlaşıyor, son baktığımdan beri ne değişti? Ekranın büyük kısmı bu yüzden haritadır ve harita bir zemin deseni değil, gerçek arazidir: Zagros'un ardı, Hürmüz'ün darlığı, Levant'ın sıkışıklığı haberin ne anlama geldiğini söyler.

Görünümün kaynağı arazi ve sondaj işidir. Bir yere düşen her haber, o yerden çıkarılmış bir **karota** bir dilim ekler. En eski dilim altta, en yeni üsttedir. Yükseklik ne kadar yazıldığını, profil işin nasıl geliştiğini anlatır.

Konu insanların öldüğü olaylardır. Ses ağırbaşlıdır: kutlama, puan, rozet, zıplayan ya da parlayan öğe yoktur.

## Colors

Renk yalnız bir şey anlatır. Dört veri rengi vardır ve başka hiçbir yerde süs olarak kullanılmaz: `news` sıradan haber, `event` olay (şiddet 3), `critical` kritik (4), `grave` çok ağır (5).

Renk hiçbir zaman tek başına anlam taşımaz. Kritik dilim hem renkli hem daha geniş ve kalındır, üstünde bir koyu kertik vardır; çok ağırda iki kertik. Listede renkli zeminin yanında "Kritik" yazar.

Üç yüzey vardır. **Kâğıt** (`paper`) okunan her şeydir: haber listesi, hap düğmeler, pencereler. **Derin** (`deep`) hüküm verilen yerdir: durum paneli ve zaman şeridi; rengini haritadaki denizin en koyu tonundan alır. **Arazi** ikisinin altındadır. Dördüncü bir yüzey açma; ayrım gerekiyorsa `well` tonu yeter.

`deep` üstünde veri renkleri gündüzde de gecedeki açık karşılıklarıyla çizilir, yoksa kontrast düşer.

Yazıda `event` yerine `event-text`, `critical` yerine `critical-text` kullan: dolgu renkleri küçük yazıda okunmaz.

## Typography

Aile Alegreya Sans'tır: Türkçe harfleri tamdır, küçük boyda sıcak kalır ve haritadaki ülke adlarıyla aynı eli taşır. Deniz ve körfez adları harita geleneğine uyup Alegreya italikle yazılır; italik başka yerde kullanılmaz.

Rakamlar `lining` ve `tabular`dır. CSS'te `font:` kısaltması bu ayarı sıfırlar; `base.css` onu her öğede zorlar, yoksa 0 küçük "o" gibi okunur. Ülke adları haritada büyük harf ve açık aralıkla yazılır; çevirme `toLocaleUpperCase('tr')` ile yapılır. Arayüzün geri kalanı cümle düzenindedir.

Büyük rakam yalnız başına durmaz: altında neyi, hangi sürede saydığı, yanında önceki dönem yazar. Panelin başlığı bir etiket değil bir cümledir ("Son 24 saatte 13 kritik olay, en çok Levant'ta").

## Layout

Harita bütün pencereyi kaplar, paneller onun üstünde durur. Solda ve altta tek parça L biçimli konsol (durum + zaman şeridi), sağda okuma kâğıdı. Konsol haritayı kutuya almaz; köşesi içine girer.

Sağ kâğıt aynı anda tek bir şey gösterir. Öncelik: işaret formu, durum özeti, yer dosyası, sekmeler. Yeni bir içerik geldiğinde yeni bir panel açma, bu sıraya bir sayfa ekle.

Üst çubuk 1240–1599 arasında haritanın sağ kenarına uzanır; harita araçları onun altından başlar. Yer daralınca etiketler kısalır ("Anahtar", "1 sessiz", göz simgesi ve sayı), hiçbiri kaybolmaz; tam adları erişilebilir adda ve ipucunda durur.

Harita **neresi** sorusuna, sağ kâğıt **ne yazılmış** sorusuna cevap verir. Haber metnini haritaya koyma.

Telefon ayrı bir düzendir: üstte harita, altta konsol, en altta beş sekme. Yer çipleri haritada adı sığmayan her yere ulaştırır. Yan çevrilince konsol sağa geçer.

Beş eşik vardır: 860 pikselin altı telefon, 980'in altında (dikey tablet) zaman şeridi durum kartının altına iner, 1240'ın altında bölge düğmeleri ikinci satıra iner, 1320'nin altında paneller daralır, 1180×760'tan küçükte Levant yakın görünümü yerine tek karot durur.

## Elevation & Depth

Işık kuzeybatıdan gelir. Arazinin gölgesi, karotların gölgesi ve panellerin gölgesi bu yöne uyar; karotun gölgesi sağ alta düşer.

İki gölge vardır: paneller için uzun, etiketler için kısa. Gece ikisi de çok ince bir açık halka ile başlar, çünkü koyu zeminde gölge tek başına kenar vermez.

Bir panelin içindeki kutuya gölge verme.

## Shapes

Yuvarlaklık içe doğru azalır: panel, içindeki kutu, denetim. Yazılı düğmeler ve yer etiketleri haptır.

Haritadaki geometri yuvarlak değildir. Karot elips tabanlı silindirdir; ülke çubuğu düz ve köşelidir, çünkü bir noktayı değil bir ülkeyi sayar.

## Motion & Micro-interaction

Hareket yalnız iki işe yarar: nereye gidildiğini göstermek (harita kayması) ve zamanı oynatmak. Denetimler basınca hafifçe küçülür. Geçişler yalnız `transform`, `opacity` ve renk üstündedir.

Kendiliğinden dönen tek şey özet şerididir ve durdurma düğmesi vardır. `prefers-reduced-motion` açıkken harita kaymadan gider, şerit dönmez.

## Voice & Content Strategy

Türkçe, kısa, ölçülmüş. Bilinmeyen bilinmiyor diye yazılır: sunucu yanıt vermediyse "Seviye bilinmiyor", okunuyorsa "Haberler okunuyor…". Sıfır ancak gerçekten sayılmış bir sıfırsa yazılır.

Makinenin yazdığı metin "Makine özeti" etiketini taşır. Sayımdan üretilen özet bunu söyler.

Hata ne olduğunu, ne yapılacağını ve düğmesini birlikte verir. Silme onay ister; geri alınabilen iş bildirimde "Geri al" taşır.

## Components

**Karot.** Bir yerin haberleri. Dilim ölçüleri ve tonları `frontend/src/panels/mapPanel/core.ts` içindedir; her yerde oradan çizilir. Yakın noktalar tek tabanda birleşir.

**Konum kesinliği.** Üç ayrı işaret vardır ve karıştırılmaz. Şehir: dolu taban üstünde karot. Bölge ("Golan Tepeleri"): kesikli, geniş taban. Yalnız ülke biliniyorsa: karot yok; ülkenin adı, sayı ve düz çubuk. Ülkesi bilinen haberi bir şehre koymak yalan olur.

**Ad yerleşimi.** Bütün adlar haber ağırlığına göre tek sırada yer arar. Yer bulamayan ad yazılmaz, başkasının üstüne binmez, kılavuz çizgi çekilmez. Ülke adı kendi toprağından çıkmaz. Yazılmayan yer Yerler sekmesinde ve telefonda çiplerdedir.

**Levant yakın görünümü.** Bölge ölçeğinde bu kıyı bir parmak kadardır ve haberin yarısı oradadır. Yer varsa kendi ölçeğinde ikinci bir harita açılır, yoksa "Levant, N yer" karotu durur ve basınca yakınlaşır.

**Zaman şeridi.** Eksenin üstünde olaylar şiddete göre yığılır, altında öteki haberler noktalı dokuyla durur. "Şimdi" beyaz çizgi, son bakış kesikli yeşil çizgidir. Seçilen aralık haritayı ve listeyi birlikte daraltır; ikisi hiçbir zaman farklı bir süreyi göstermez.

**Son bakışınız.** Listede ve şeritte aynı ana konan iki çizgidir. Okunmamış sayısı yerine "neresinden beri yeni" bilgisini verir.

**Token sayfası.** `/design-tokens` bütün tonları, karot ölçülerini ve denetimleri iki temada gösterir; token değişince önce oraya bak.

## Do's and Don'ts

- Yeni bir ölçü gerekiyorsa önce var olan işaretlerden birinin onu taşıyıp taşımadığına bak.
- Yeni bir panel iki temada, 1440 ve 390'da, yoğun ve sakin günde gözle bakılmadan bitmiş sayılmaz.
- Haberin yerini tahminle nokta yapma.
- Düz gri zemin, kart ızgarası, ince çizgiyle bölünmüş tablo duvarı kurma.
- Isı haritası yalnız operatörün açtığı yoğunluk katmanıdır; varsayılan görünüme girmez.
- Parlama, nabız gibi atan nokta ve radar süpürmesi kullanma.
- Veri rengini düğmede, başlıkta ya da süste kullanma.
- Kaynağın adını, saatini ya da teyit sayısını yer kazanmak için gizleme.

## Referanslar

| Kaynak | Alınan | Alınmayan |
|---|---|---|
| [Bellingcat TimeMap](https://ukraine.bellingcat.com/) | Olay, zaman ve kaynak listesinin birlikte açılması | Siyah kutular, tek çizgiye yığılmış zaman |
| [Airwars](https://airwars.org/conflict/israel-and-gaza-2023/) | Konum kesinliğini açıkça göstermek | Katalog düzeni |
| [World Monitor](https://worldmonitor.app/dashboard) | Tazelik ve kaynak sayısı | Panel duvarı, her yerde mono yazı |
| [USGS](https://earthquake.usgs.gov/earthquakes/map/) | Liste ile haritanın eşliği | Varsayılan altlık |
