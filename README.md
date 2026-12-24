# Yaprak

PDF ve EPUB kitapları gerçek bir kitap gibi sayfa çevirerek okutan, üzerinde çizim ve vurgu yapılabilen web uygulaması. Dosyalar tarayıcıda işlenir, hiçbir sunucuya gönderilmez.

![Sayfa çevirme animasyonu](docs/sayfa-cevirme.gif)

| Vurgu ve çizim                         | Raf                         |
| -------------------------------------- | --------------------------- |
| ![Vurgu ve çizim](docs/isaretleme.png) | ![Raf ekranı](docs/raf.png) |

## Kurulumsuz kullanım

`Yaprak.html` tek dosyadır: çift tıkla, tarayıcıda açılır. Node.js, komut satırı veya internet gerekmez. Dosyayı kendin üretmek için `npm run build:single` çalıştır; çıktı `dist-single/index.html` olur.

## Geliştirme

Node.js 22.13 veya üstü gerekir.

```bash
npm install
npm run dev        # geliştirme sunucusu
npm test           # birim ve bileşen testleri
npm run build      # üretim derlemesi (dist/)
```

Uçtan uca testler üretim derlemesine karşı çalışır:

```bash
npx playwright install chromium
npm run test:e2e
```

Diğer komutlar: `npm run lint`, `npm run typecheck`, `npm run format`. Hazır kurulu bir Chromium kullanmak için `CHROMIUM_PATH` ortam değişkenini ayarla.

## Özellikler

- **Biçimler:** PDF ve EPUB (kopya korumasız)
- **Okuma:** sürükle-bırak veya dosya seçici; tıklama, sayfayı herhangi bir yerinden tutup sürükleme, klavye ve dokunmatik kaydırma ile çevirme; tek/çift sayfa; %50–%400 yakınlaştırma (telefonda iki parmakla); sentezlenmiş sayfa sesi
- **Gezinme:** içindekiler, metin araması, küçük resimler, notlu yer imleri, kaldığın sayfadan devam
- **İşaretleme:** kalem, metne oturan fosforlu vurgu, üstünü çizme, silgi, geri alma; asıl PDF'e dokunmadan bu tarayıcıda saklanır
- **Görünüm:** gündüz, sepya ve gece teması; Türkçe ve İngilizce arayüz; telefon düzeni

Klavye kısayolları için uygulamada `?` tuşuna bas.

## Mimari

```mermaid
flowchart TB
  subgraph ui [React arayüzü: src/features]
    library[library<br/>raf, IndexedDB]
    viewer[viewer<br/>durum, oturum, paneller]
    flip[flip<br/>kitap ve animasyon]
    annotate[annotate<br/>çizim ve vurgu]
  end
  subgraph core [Çerçeveden bağımsız: src/core]
    book[book<br/>BookSource, RenderQueue]
    pdf[pdf<br/>PdfDocument]
    epub[epub<br/>EpubDocument]
    client[text/TextClient]
  end
  subgraph workers [Web Worker]
    parse[pdf.worker<br/>ayrıştırma, metin çıkarma]
    paint[pdf.renderer<br/>canvas çizimi]
    text[text.worker<br/>satırlar, arama, vurgu alanları]
  end
  library --> viewer
  viewer --> flip
  flip --> annotate
  viewer --> book & client
  flip --> book
  book --> pdf & epub
  annotate --> client
  pdf --> parse & paint
  client --> text
  flip --> spf[(StPageFlip)]
```

- **`src/core`** React, Zustand veya `features` içinden bir şey içe aktaramaz. Bunu ESLint kuralı denetler.
- **`BookSource`** arayüzünün ardında PDF ve EPUB aynı görünür; çevirme, arama ve çizim kodu biçimi bilmez.
- **`viewer/session.ts`** kitabın yaşam döngüsünü (açma, şifre, indeksleme, kayıt, kapatma) bileşenlerin dışında yönetir.
- **`viewer/store.ts`** geçerli sayfanın tek kaynağıdır. Kitap bu duruma uyar, kullanıcının çevirmeleri de duruma geri yazılır.

### EPUB nasıl sayfalanıyor

EPUB'un sabit sayfası yoktur. Yaprak her bölümü gizli bir çerçevede, sütunları sayfa boyunda olan bir düzene yerleştirir, kelimelerin ve görsellerin konumunu geri okur ve sayfaları canvas'a çizer. Sayfa boyu ilk açılışta cihaza göre seçilir (440×660 veya telefonda 360×600) ve kitapla birlikte saklanır; böylece sayfa numaraları ve çizimler kaymaz. Çerçevede betik çalışması kapalıdır, uzak adresler temizlenir. ZIP açma için tarayıcının `DecompressionStream` arayüzü kullanılır, ek paket yoktur.

### Büyük PDF'lerde bellek ve akıcılık

- Bütün sayfalar boş kabuk olarak vardır. Yalnızca açık sayfanın çevresindekiler canvas tutar: çift sayfa görünümünde en fazla 8 canvas, doküman 10 sayfa da olsa 600 sayfa da olsa.
- Tek bir öncelikli kuyruk önce ekrandaki sayfayı, en son küçük resimleri çizer. Sayfa dönerken kuyruk durur.
- Canvas `devicePixelRatio` ile ölçeklenir ve 12 megapiksel ile sınırlanır.

600 sayfalık test PDF'inde, GPU'suz (yazılımsal çizim) 2 çekirdekli bir sanal makinede art arda 8 çevirme ölçümü: medyan kare süresi 16,7 ms, 95. yüzdelik 33,4 ms, 50 ms'yi aşan ana iş parçacığı görevi yok. Gerçek ekran kartlı bir cihazda ayrıca ölçülmedi.

## Kararlar

| Konu          | Seçim                  | Gerekçe                                                                                                                                    |
| ------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| TypeScript    | 6.0 (7.x değil)        | `typescript-eslint` henüz 6.1 ve üstünü desteklemiyor.                                                                                     |
| Çizim         | pdf.js 6 `rendererSrc` | Canvas çizimini de worker'a taşır; desteklenmeyen tarayıcıda pdf.js kendiliğinden ana iş parçacığına döner.                                |
| StrictMode    | Kapalı                 | `react-pageflip` 2.0.3, StrictMode'un çift `ref` çağrısında her sayfayı iki kez kaydediyor.                                                |
| Tek dosya     | Klasik worker'lar      | Tarayıcılar `file://` sayfalarında modül worker'larını reddediyor; `*.single.ts` modülleri worker'ları ve pdf.js verilerini dosyaya gömer. |
| Dosya kimliği | SHA-256                | Aynı PDF yeniden yüklenince kopya oluşmaz, kaldığı sayfadan açılır.                                                                        |
| Sayfa sesi    | Web Audio ile sentez   | Ses dosyası ve lisansı gerekmez.                                                                                                           |

**StPageFlip uyarlaması.** Kütüphane 2.0.7 sürümünde bakımsız görünüyor. `flip/FlipController.ts`, kaynak kodunda doğrulanan beş sınırı giderir: tek sayfa modunda dönen sayfanın canvas'ının boş kalması, her karede bütün sayfaların gezilmesi, çizim döngüsünün durmaması, boyutun sonradan değişememesi ve sürüklenen sayfanın köşesinin imlece sıçraması. Sürüm yükseltilirse bu dosya gözden geçirilmeli.

## Gizlilik

Üretim derlemesine eklenen Content Security Policy, tarayıcının uygulamanın kendi kaynağı dışında bir adrese bağlanmasını engeller. PDF şifreleri saklanmaz.

Raftaki PDF'ler, yer imleri, notlar ve çizimler bu tarayıcının IndexedDB'sinde şifrelenmeden durur. Ortak bilgisayarda işin bitince dosyayı raftan kaldır.

## Bağımlılıklar

| Paket                                                                                           | Neden                                                                                                        |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `react`, `react-dom`                                                                            | Arayüz                                                                                                       |
| `pdfjs-dist`                                                                                    | PDF ayrıştırma, çizim ve metin katmanı                                                                       |
| `react-pageflip`, `page-flip`                                                                   | Sayfa çevirme animasyonu (ikincisi birincinin motoru; sürümü `latest` yerine sabitlemek için açıkça eklendi) |
| `zustand`                                                                                       | Durum yönetimi                                                                                               |
| `idb`                                                                                           | IndexedDB için Promise arayüzü                                                                               |
| `@fontsource-variable/martian-mono`, `@fontsource-variable/schibsted-grotesk`                   | Yazı tiplerini Google'a istek atmadan kendi kaynağımızdan sunmak                                             |
| `vite`, `@vitejs/plugin-react`, `typescript`, `@types/*`                                        | Derleme ve tip denetimi                                                                                      |
| `vitest`, `jsdom`, `@testing-library/*`, `fake-indexeddb`                                       | Birim ve bileşen testleri                                                                                    |
| `@playwright/test`                                                                              | Uçtan uca testler                                                                                            |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `globals`, `prettier` | Kod kalitesi                                                                                                 |

## Bilinen sınırlamalar

- Kopya korumalı (DRM) EPUB'lar açılmaz. Sabit düzenli EPUB'lar (çizgi roman, dergi), MathML, CSS ile üretilen içerik ve arka plan görselleri aslına uygun görünmeyebilir. Yazı boyutu değiştirilemez.
- EPUB sayfa sınırları sistem yazı tiplerine bağlıdır; başka bir cihazda sayfa numaraları farklı olabilir.
- Çizimler PDF'e aktarılmaz ve cihazlar arasında eşitlenmez. Tarayıcının site verilerini silmek onları da siler.
- Vurgu satırlara oturur; çok sütunlu sayfalarda yan sütunu da kapsayabilir.
- Taranmış (görüntü) PDF'lerde metin olmadığı için arama çalışmaz; OCR yok.
- PDF içindeki bağlantılar ve form alanları tıklanamaz.
- Yakınlaştırınca fare sürüklemesi sayfayı kaydırır; çevirmek için oklar veya düğmeler kullanılır.
- Uçtan uca testler yalnızca Chromium'da koşuldu; Safari ve Firefox denenmedi.

## Test kitapları

`e2e/fixtures/` içindeki PDF'ler bu projenin kendi kaynak kodundan `scripts/make-books.py` ile üretildi. EPUB örnekleri aynı betiğin yazdığı kısa metinlerdir.

## Lisans

MIT
