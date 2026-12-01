# Prompt gambar benda Rumah Dukun (dunia Gaib)

Lima benda untuk ruangan di bawah hero GAIB (`src/Rumah.jsx`). Selama gambarnya
belum ada, ruangan memakai gambar SVG sebagai pengganti. Begitu foto ditaruh di
folder ini dan script dijalankan, foto langsung menggantikan gambar SVG-nya.

Semua benda harus terlihat seperti diambil di ruangan yang sama dengan
`public/textures/scene.jpg`: kayu jati tua, cahaya lilin hangat dari kiri bawah,
dan garis cahaya coral tipis dari belakang.

## Cara pakai

1. Untuk setiap benda, salin **Resep gaya**. Ganti `[BENDA]` dengan deskripsi dari
   tabel, dan `[RASIO]` dengan rasio di kolomnya. Prompt sengaja ditulis dalam
   bahasa Inggris karena generator gambar paling patuh pada bahasa Inggris.
2. **Latar harus abu-abu polos** (atau transparan kalau generatornya bisa, misalnya
   ChatGPT dengan "transparent background"). Jangan pakai latar hitam, karena kayu
   gelap akan ikut terhapus saat dipotong.
3. Buat 3–4 variasi dan pilih yang paling cocok. Setelah ada satu yang bagus,
   lampirkan gambar itu dan tambahkan "Match the exact lighting, materials and
   camera angle of the attached image." untuk benda berikutnya.
4. Simpan di folder ini dengan nama file yang **mengandung id benda**, misalnya
   `lemari.png` atau `Lemari pusaka (lemari).png`. Ukuran minimal 1024 px, format
   PNG, JPG, atau WEBP.
5. Jalankan `node scripts/rumah.mjs`. Script akan menghapus latar, memotong ruang
   kosong, menyimpan `public/rumah/<id>.webp`, dan mendaftarkannya di
   `public/rumah/manifest.json`. Ruangan otomatis memakai foto itu.
6. Kalau rasio foto jauh berbeda dari kolom **Rasio**, ubah `ar` milik benda itu di
   `OBJECTS` (`src/Rumah.jsx`). Ukuran dan posisinya juga diatur di sana (`x`, `b`,
   `w`).

## Resep gaya (sama untuk semua)

```
Product photograph of [BENDA], an antique Javanese household object, standing
on nothing, isolated.
Seen straight on from eye level, very slightly from above, the whole object in
frame with a little empty space around it. Aspect ratio [RASIO].
Background: plain flat neutral mid-grey (#808080), seamless, no floor, no
shadow on the background, no horizon, nothing else in the frame.
Lighting: one low warm candle light from the lower left, a thin muted coral
(#E05A4E) rim light from behind on the right edge, deep soft shadows on the
object itself.
Aged, real, tactile materials: dark teak wood, tarnished brass, worn paint.
Cinematic, photorealistic, 50mm lens, everything in focus.
No text, no letters, no numbers, no logos, no hands, no people, no ritual
symbols, no skulls, no blood.
```

## Lima benda

| File | Benda | Rasio | `[BENDA]` |
|---|---|---|---|
| `lemari.png` | Lemari pusaka | 2:3 | a tall carved Javanese teak wardrobe with two doors, arched panels carved into each door, brass knobs, a curved carved crown on top and short square feet; the right door is open a crack with warm golden light leaking out |
| `kitab.png` | Kitab primbon di meja | 3:2 | a thick old leather-bound book with a deep red cover and a brass clasp, lying closed on a low carved wooden side table, the edges of its yellowed pages glowing faintly |
| `lilin.png` | Lilin dan kendi | 4:5 | a round terracotta kendi water jug with a short spout on the left, and on its right a single lit cream-coloured pillar candle on a small brass dish, a thin wisp of smoke above the flame |
| `cermin.png` | Cermin | 2:5 | a tall oval standing mirror in an ornate tarnished brass frame on a three-legged dark wooden stand; the mirror glass is dark and smoky, reflecting nothing clearly |
| `kucing.png` | Kucing hitam (lihat catatan di bawah) | 1:2 | a black cat sitting upright facing the camera, tail curled around its paws, glowing amber eyes, fur catching a coral rim light |

## Catatan untuk kucing

Kucing di ruangan bisa berjalan, bersembunyi, matanya mengikuti kursor, dan bisa
dielus. Matanya digambar ulang di atas foto, tepat di posisi mata asli
(`PHOTO.eyes` di `src/Kucing.jsx`, dalam piksel foto hasil potong
`public/rumah/kucing.webp`). Jadi kalau foto kucing diganti, minta Claude mengukur
ulang posisi matanya. Pose terbaik: duduk tegak menghadap kamera, kedua mata
terbuka lebar.

## Kalau hasilnya meleset

- **Latar tidak rata atau ada lantai**: tambahkan "pure flat grey studio backdrop,
  no gradient, no floor, no surface" di awal prompt.
- **Muncul tulisan di kitab**: ulangi "no text, no script, no letters on the cover".
- **Benda terpotong di tepi gambar**: minta "the entire object visible, nothing
  cropped".
- **Script menghapus terlalu banyak atau terlalu sedikit**: beri tahu Claude,
  ambang potongnya (`KEY`) bisa disetel di `scripts/rumah.mjs`.
