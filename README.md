# Tavla

[**tavla.ozankaya.net**](https://tavla.ozankaya.net) · Türkçe, tek kişilik ve çevrimiçi tavla.

Bir pula ve hedefine dokun veya pulu sürükle. Hamleni onaylayana kadar geri alabilirsin. Online modda **Eşleş** ile sıradaki gerçek oyuncuyla karşılaş veya özel bir masa açıp tek kullanımlık davet bağlantısını paylaş.

## Oyun

- **Kurallar** sekmesinden klasik ve modern tavlayı örneklerle inceleyebilirsin. İki açıklama arasında geçiş yapmak masanın kurallarını değiştirmez.
- **Ayarlar → Otomatik hamle onayı** varsayılan olarak kapalıdır. Açıldığında son oynanabilir hamleyle sıra rakibe geçer. Hiç hamlen yoksa **Pas geç** düğmesini kullan. Tercih yalnızca kendi tarayıcında saklanır.
- Kırılan pullar orta çubuğa taşınır. Cihazında hareket azaltma açıksa kırık pulun yeri kısa süre vurgulanır.

- **Klasik** varsayılan kural setidir. Tek kişilik oyuna oyuncu başlar. Online masada ilk oyuncu rastgele seçilir. Sonraki ele kazanan başlar. Mars iki puandır.
- **Ayarlar → Modern tavla** seçeneğiyle 5 puanlık maç açabilirsin. Her el iki taraf için birer zar atılır, eşitlikte tekrarlanır. Yüksek atan, bu iki zarı kullanır. Açılıştan sonra kendi sıranda zar atmadan vido teklif edebilirsin. Teklifi reddeden, küpün mevcut değerini kaybeder. Kabul eden, küpü ve bir sonraki teklif hakkını alır. Mars iki, katmerli mars üç kat puan kazandırır. İlk kez 4 puana ulaşılmasını izleyen elde vido kapalıdır.
- Rastgele eşleşmeler aynı kural setini kullanan oyuncuları bulur. Davet bağlantısında masayı açan tarafın kuralları geçerlidir.
- **+** işaretli hedefler aynı pulu birden fazla zarla ilerletir. Ara duraklar tek tek kontrol edilir. Zar sırası farklı sonuçlar verirse yolu seçebilirsin. Geri al, bir seferde oynanan tüm adımları ve kırılan pulları geri yükler.
- Node.js sunucusu zarları üretir ve her hamleyi doğrular. İki oyuncu da kendi taşlarını 24'ten 1'e doğru oynar.
- İlk üç seviye sırasıyla rastgele hamle, yüksek değişkenlikli pozisyon değerlendirmesi ve düşük değişkenlikli değerlendirme kullanır.
- Zor ve Usta seviyelerinde ayrı bir süreçte [GNU Backgammon](https://www.gnu.org/software/gnubg/) çalışır. Zor 0-ply, Usta 2-ply ayarında gürültüsüz analizin ilk önerisini oynar. Tek bir yasal sonuç veya doğrudan galibiyet varsa motor çağrılmaz. Motor hatasında zorluk düşmez, yeniden deneme sunulur.
- Oyuna aynı sekmeden tekrar bağlanılabilir. Çevrimiçi rakip 60 saniye içinde dönmezse bağlı oyuncu kazanır.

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
