# Aset 3D dunia Gaib

Dunia Gaib (`src/gaib/`) sudah jalan dengan **placeholder buatan kode**: rumah
joglo, perabot, kucing, dan dukun semuanya dirakit dari bentuk dasar. Begitu file
di bawah ditaruh di folder ini, Claude akan mengompres dan memasangnya
(`node scripts/gaib-assets.mjs`, menulis ke `public/gaib/`).

Taruh file **persis dengan nama di kolom File**. Lisensi harus CC0 atau CC-BY. Untuk
CC-BY, catat nama pembuat dan link-nya di tabel **Kredit** di bawah, karena akan
ditampilkan di situs.

## Checklist

| Sudah? | File | Isi | Syarat | Cari di |
|---|---|---|---|---|
| [x] | `kucing.glb` atau folder `kucing/` | **Dipilih: [Somali Cat Animated ver 1.2](https://sketchfab.com/3d-models/somali-cat-animated-ver-12-e185c3fd92b64c32b4515a32b29252fc)** oleh DreamNoms (CC BY 4.0). Klik *Download 3D model*, pilih **glTF** (GLB kalau ada). Zip glTF diekstrak ke `assets-src/gaib/kucing/`. Warnanya dibuat hitam oleh situs. | Animasi minimal **Walk** dan **Idle**. Bonus: **Sit**, **Run**, **Lie**/**Sleep**. Di bawah ±30 ribu segitiga. GLB atau FBX. | [Sketchfab](https://sketchfab.com/search?features=downloadable+animated&q=cat&type=models) (sudah terfilter Downloadable dan Animated; di filter License pilih CC0 atau CC Attribution). Alternatif berbayar sekitar $5: [kag3d 3D Cat + animations](https://kag3d.itch.io/3d-cat) (GLB, Idle dan Walk). Gratis CC0 untuk dicek: [Cat Pilot di OpenGameArt](https://opengameart.org/content/cat-pilot-rigged-animated). |
| [x] | `dukun.glb` — **dipakai: [Parameswara Chronicles: Sorcerer Sitting](https://sketchfab.com/3d-models/parameswara-chronicles-sorcerer-sitting-d8526aab1e8644199c8fe426fed92ecd)** (CC BY 4.0). Baris Mixamo di bawah hanya kalau mau menambah animasi. ~~`dukun.fbx`~~ | Karakter dukun dari Mixamo, **dengan skin** (T-pose) | Satu karakter manusia. Pilih yang paling mirip dukun/shaman, atau unggah model shaman CC-BY dari Sketchfab lalu klik *Auto-Rig* di Mixamo. | [mixamo.com](https://www.mixamo.com) (gratis, login Adobe) |
| [ ] | `dukun-duduk.fbx` | Animasi *Sitting Idle* | Download: Format FBX, **Without Skin**, 30 fps. | Mixamo, cari "Sitting Idle" |
| [ ] | `dukun-bicara.fbx` | Animasi *Sitting Talking* | Without Skin. | Mixamo, cari "Sitting Talking" |
| [ ] | `dukun-berdiri.fbx` | Animasi *Sitting To Standing* | Without Skin. | Mixamo |
| [ ] | `dukun-sihir.fbx` | Animasi sihir, mis. *Standing 2H Magic Area Attack* atau *Spell Casting* | Without Skin. | Mixamo, cari "magic" atau "spell" |
| [ ] | `props/` (folder) | Perabot dan properti | Kuali, botol ramuan, lilin, peti, rak buku, buku, lemari, meja. Taruh file glTF/GLB-nya di folder `props/`. | [Quaternius Fantasy Props MegaKit](https://quaternius.com/packs/fantasypropsmegakit.html) (CC0), [Medieval Furniture](https://bohdan-radchenko.itch.io/medieval-furniture) (CC0) |
| [ ] | `rumah.glb` (opsional) | Rumah joglo low-poly | Di bawah ±50 ribu segitiga. Kalau tidak ada, kerangka rumah tetap dibuat lewat kode. | CGTrader (filter free), Sketchfab cari "joglo" |

## Catatan

- **Mixamo**: unduh karakter sekali dengan skin (`dukun.fbx`), lalu setiap animasi
  *Without Skin* supaya ukuran file kecil. Semua animasi harus dari karakter yang
  sama.
- **FBX ke GLB**: script akan mengonversi otomatis kalau `fbx2gltf` terpasang (Claude
  akan minta izin dulu sebelum memasangnya). Cara lain: buka di Blender, lalu
  *File → Export → glTF 2.0 (.glb)*.
- **Ukuran**: total semua aset setelah dikompres ditargetkan di bawah 8 MB supaya
  tetap cepat di HP.

## Kredit (isi untuk aset CC-BY)

| Aset | Pembuat | Link | Lisensi |
|---|---|---|---|
| Mbah Dukun | Dr Helmi Norman | https://sketchfab.com/3d-models/parameswara-chronicles-sorcerer-sitting-d8526aab1e8644199c8fe426fed92ecd | CC BY 4.0 |
| Kucing | DreamNoms | https://sketchfab.com/3d-models/somali-cat-animated-ver-12-e185c3fd92b64c32b4515a32b29252fc | CC BY 4.0 |
