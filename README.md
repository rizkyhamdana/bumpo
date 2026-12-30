# Bumpo

Game rebutan mahkota 3D di browser. Empat karakter saling tampar, angkat, dan lempar selama 60 detik. Yang memegang mahkota paling lama menang, dan 10 detik terakhir dihitung dua kali.

**[Coba game](https://bumpo.rizkyhamdana.my.id)** · butuh keyboard, tanpa instal

![Rekaman permainan Bumpo](web/landing/media/gameplay.jpg)

## Isi permainan

- Solo melawan satu sampai tiga bot dengan gaya main yang berbeda, atau online 2 sampai 4 orang lewat kode room.
- Letak jebakan, bukit, dan benda diacak setiap pertandingan: lantai jeblos, bola gelinding, tinju raksasa, palu, kipas, dan trampolin.
- Tiga power-up: tinju pegas, kulit pisang, dan sepatu roket.
- Tiga kamera: third person, first person, dan arena dari atas.
- Musik dan semua efek suara dibuat lewat kode, tanpa berkas rekaman.

| Tombol | Fungsi |
|---|---|
| W A S D, Shift, Spasi | Gerak, lari, lompat |
| Spasi berkali-kali | Lepas saat diangkat |
| Q | Pakai power-up |
| Klik kiri | Tampar |
| Tahan E, lalu lepas | Angkat, lempar |
| Klik kanan + geser | Putar kamera |
| V, H | Ganti kamera, lihat semua tombol |

## Cara kerjanya

Semua aturan main ada di satu crate Rust: gerak, tabrakan, ragdoll, jebakan, bot, dan skor, dihitung 60 kali per detik. Crate yang sama dipakai di tiga tempat:

```
arena/   aturan main (Rust)
 ├─ WebAssembly di browser      → mode solo
 ├─ server/  Rust + axum        → online di jaringan lokal
 └─ cloud/   Durable Objects    → online di Cloudflare, satu room satu objek

web/     tampilan (Three.js), kamera, suara, dan halaman perkenalan
assets/  model GLB dari Blender
```

Browser hanya mengirim input dan menggambar hasilnya. Posisi, pukulan, dan skor online diputuskan di server.

Beberapa hal yang menarik untuk dilihat:

- [`arena/src/layout.rs`](arena/src/layout.rs) menyusun arena acak yang tetap adil. Tesnya memeriksa 9.999 seed untuk 2 sampai 4 pemain.
- [`arena/src/doll.rs`](arena/src/doll.rs) adalah ragdoll 11 titik dengan integrasi Verlet.
- [`web/sound.mjs`](web/sound.mjs) dan [`web/music.mjs`](web/music.mjs) membuat suara dan lagu dengan Web Audio.
- [`web/multiplayer-aim.test.mjs`](web/multiplayer-aim.test.mjs) memainkan satu ronde penuh dengan dua klien dan mencocokkan setiap snapshot.

## Menjalankan sendiri

Butuh Rust stabil, Node.js 22, dan target WebAssembly.

```sh
rustup target add wasm32-unknown-unknown
npm ci --prefix web
./build.sh
```

Buka `Bumpo.html` untuk main solo. Untuk online di jaringan sendiri:

```sh
cargo run --locked --manifest-path server/Cargo.toml
```

Lalu buka `http://127.0.0.1:8136` di dua tab, buat room, dan masukkan kodenya.

## Tes

```sh
cargo test --locked --manifest-path arena/Cargo.toml
cargo test --locked --manifest-path server/Cargo.toml
npm test --prefix web
```

Tes multiplayer butuh server yang berjalan dengan arena tetap:

```sh
BUMPO_SEED=0 cargo run --locked --manifest-path server/Cargo.toml
node web/multiplayer-aim.test.mjs
```

## Hak cipta

© 2026 [Rizky Hamdana](https://rizkyhamdana.my.id). Kode, karakter, dan aset boleh dilihat, tetapi tidak untuk dipakai ulang atau disebarkan tanpa izin. Three.js memakai lisensi MIT.
