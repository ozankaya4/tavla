# Tavla

[**tavla.ozankaya.net**](https://tavla.ozankaya.net) · Türkçe, tek kişilik ve çevrimiçi tavla.

Bir pula ve hedefine dokun veya pulu sürükle. Hamleni onaylayana kadar geri alabilirsin. Online modda **Eşleş** ile sıradaki gerçek oyuncuyla karşılaş veya özel bir masa açıp tek kullanımlık davet bağlantısını paylaş.

## Oyun

- **Kurallar** sekmesinden klasik ve modern tavlayı örneklerle inceleyebilirsin. İki açıklama arasında geçiş yapmak masanın kurallarını değiştirmez.
- Ayarlar’daki üç otomatik oyun seçeneği birbirinden bağımsızdır. Başlangıçta kapalıdır ve tercihlerin bu tarayıcıda saklanır.
  - **Otomatik zar** sıran geldikten 180 ms sonra zarları atar. Vido hakkın varsa teklif verebilmen için 1,5 saniye bekler.
  - **Zorunlu hamleleri otomatik oyna** tek yasal adımı oynar. Bütün yollar aynı konuma çıkıyorsa hamleyi tamamlar. Geri aldığında yeni bir hamle yapmanı bekler.
  - **Otomatik hamle onayı** son oynanabilir hamleyle sırayı rakibe geçirir. Hiç hamlen yoksa kısa bir **Pas** bildirimiyle otomatik geçersin.
- Kırılan pullar orta çubuğa taşınır. Cihazında hareket azaltma açıksa kırık pulun yeri kısa süre vurgulanır.

- **Klasik** varsayılan kural setidir. Tek kişilik oyuna oyuncu başlar. Online masada ilk oyuncu rastgele seçilir. Sonraki ele kazanan başlar. Mars iki puandır.
- **Ayarlar → Modern tavla** seçeneğiyle 5 puanlık maç açabilirsin. Her el iki taraf için birer zar atılır, eşitlikte tekrarlanır. Yüksek atan, bu iki zarı kullanır. Açılıştan sonra kendi sıranda zar atmadan vido teklif edebilirsin. Teklifi reddeden, küpün mevcut değerini kaybeder. Kabul eden, küpü ve bir sonraki teklif hakkını alır. Mars iki, katmerli mars üç kat puan kazandırır. İlk kez 4 puana ulaşılmasını izleyen elde vido kapalıdır.
- Rastgele eşleşmeler aynı kural setini kullanan oyuncuları bulur. Davet bağlantısında masayı açan tarafın kuralları geçerlidir.
- **+** işaretli hedefler aynı pulu birden fazla zarla ilerletir. Ara duraklar tek tek kontrol edilir. Yalnızca kırılan pullar veya ulaşılabilecek konumlar değişiyorsa zar seçmen istenir. Geri al, bir seferde oynanan tüm adımları ve kırılan pulları geri yükler.
- Tahta, hamleni ve geri alma işlemini anında gösterir. Node.js sunucusu zarları üretir, her hamleyi doğrular ve bir uyuşmazlık olursa tahtayı düzeltir. Online masada iki oyuncu da aynı hane numaralarını ve hamle notasyonunu görür. Beyaz 24’ten 1’e, siyah 1’den 24’e ilerler. Her oyuncunun evi kendi ekranında sağ alttadır.
- İlk üç seviye sırasıyla rastgele hamle, yüksek değişkenlikli pozisyon değerlendirmesi ve düşük değişkenlikli değerlendirme kullanır.
- Zor ve Usta seviyelerinde ayrı bir süreçte [GNU Backgammon](https://www.gnu.org/software/gnubg/) çalışır. Zor 0-ply, Usta 2-ply ayarında gürültüsüz analizin ilk önerisini oynar. Tek bir yasal sonuç veya doğrudan galibiyet varsa motor çağrılmaz. Motor hatasında zorluk düşmez, yeniden deneme sunulur.
- Oyuna aynı sekmeden tekrar bağlanılabilir. Çevrimiçi rakip 60 saniye içinde dönmezse bağlı oyuncu kazanır.

## Tavla geyikleri

**Ayarlar → Tavla geyikleri** başlangıçta açıktır. Kapatırsan Pas bildirimi görünmeye devam eder. Tercih yalnızca kendi tarayıcında geçerlidir.

16 zar kombinasyonuna özel replikler var. 1-1, 3-2, 5-1, 6-2 ve 6-5 yalnızca açılış veya zar tekrarı gibi özel durumlarda yorumlanır. Düşeşle ilk pulu kırdığında ikinci bir replik çıkar. Oyun ayrıca kırıkları, kaçışları, kapıları, pul toplamayı, vido tekliflerini ve marsı yorumlar. Örneğin rakibin kırığı varken altıncı kapıyı da kapatırsan “Okullar tatil!” çıkar. Hızlı oyunda öncelik özel repliklerdedir. Animasyonlar hamleleri veya zarları bekletmez.

Bazı sözler masalarda kullanılan ifadelerden uyarlandı, bazıları bu oyun için yazıldı. Zar adları ve esprilerin kullanıldığı durumlar için [Ekşi Sözlük’teki tavla terimlerinden](https://eksisozluk.com/tavla-terimleri--127244?p=6), [oyuncu örneklerinden](https://eksisozluk.com/entry/47187781), [Uludağ Sözlük’teki tekerlemelerden](https://www.uludagsozluk.com/k/tavla-zarlar%C4%B1-ve-tekerlemeleri/) ve [Ekşi Şeyler’deki zar adlarından](https://eksiseyler.com/tavla-oyunu-sirasinda-gelen-zarlarin-farsca-telaffuzlari) yararlanıldı.

## Çalıştırma

Tüm seviyeler için Docker ile başlat.

```sh
docker build -t tavla .
docker run --rm -p 127.0.0.1:3000:3000 tavla
```

Tarayıcıda [localhost:3000](http://localhost:3000) adresini aç. Docker dışında Node.js 24, npm ve GNU Backgammon kullan. Gerekirse `GNUBG` ortam değişkeniyle çalıştırılabilir dosyanın yolunu ayarla.

```sh
npm ci
npm test
npm start
```

`SAVE` oyun durumunun yazılacağı dosya yoludur. Bu dosyayı herkese açık dizinlerin dışında tut. `ORIGIN` üretimde izin verilen WebSocket kaynağını tanımlar. Tek sunucu süreci tüm masaları yönetir.

## Yayın

GitHub Actions push ve pull request'lerde testleri çalıştırır. Başarılı main push'ları kısıtlı bir SSH komutu üzerinden yayımlanır. Sunucu güncel main sürümünü doğrular, imajı oluşturur, motor dahil testleri çalıştırır ve yeni servis sağlık kontrolünden geçmezse önceki imaja döner. Nginx ve yayın betiği örnekleri `ops/` altında.

Manrope ve DM Serif Display yazı tipleri ile Lucide simgelerinin lisansları [THIRD_PARTY.txt](THIRD_PARTY.txt) dosyasında. GNU Backgammon Docker imajına Debian paketinden kurulur.
