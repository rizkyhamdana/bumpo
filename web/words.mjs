// Every sentence the game shows, once per language.
// Events arrive as [time, kind, i, j], so each player reads them in their own.
export const words = {
  en: {
    language: "Language",
    you: "You",
    views: ["Third person", "First person", "Arena"],
    controls: [
      ["W A S D", "move"],
      ["Shift", "run"],
      ["Space", "jump, or break free when lifted"],
      ["Ctrl / F", "tackle"],
      ["Left click / J", "slap"],
      ["Hold E / K", "lift, release to throw"],
      ["Q", "use power-up"],
      ["Right click + drag", "turn the camera"],
      ["V", "switch camera"],
      ["+ / −", "zoom"],
    ],
    hints: [
      ["Left click", "slap"],
      ["Hold E", "lift, release to throw"],
      ["Space", "jump"],
    ],
    allKeys: "all controls",
    powers: [
      null,
      ["Spring glove", "punch from afar"],
      ["Banana peel", "drop it behind you"],
      ["Rocket boots", "run really fast"],
    ],
    events: {
      glove: () => "Giant glove! Jump or get out of the lane!",
      escape: (i, j) => `${i} broke free from ${j}!`,
      payback: (i, j) => `${i} got even with ${j}`,
      tease: (i, j) => `${i} smacked ${j}`,
      flung: (i) => `${i} went flying!`,
      lift: (i, j) => `${i} lifted ${j}`,
      fall: (i) => `${i} fell through!`,
      crown: (i) => `${i} grabbed the crown`,
      slip: (i) => `${i} slipped!`,
      leave: (i) => `${i} left. A bot takes over`,
      back: (i) => (i === "You" ? "You are back" : `${i} is back`),
    },
    object: (name) => (name === "You" ? "you" : name),
    news: {
      back: "Esc · Back",
      out: (s) => `Back in ${s}…`,
      kick: "Keep hitting Space! ",
      ball: "BALL! Get off the orange lane",
      punch: "GLOVE! Jump or get off the red lane",
      double: "DOUBLE POINTS! The crown counts twice",
      start: "Grab the crown in the middle!",
      gift: "Pop a bubble to get a power-up",
      button: "Step on the red button to punch the middle lane",
      lost: "Connection lost. Getting you back…",
      quit: "Press Esc again to leave the match",
    },
    home: "Home page",
    returnTo: "Back",
    leave: "Leave",
    cancel: "Cancel",
    menu: "Menu",
    rematch: "Rematch",
    replay: "Replay",
    solo: "Play solo ↵",
    online: "Online",
    guide: "How to play",
    sound: (on) => `Sound ${on ? "on" : "off"}`,
    music: (on) => `Music ${on ? "on" : "off"}`,
    character: "Character",
    opponents: "Bots",
    bots: (n) => `${n} bot${n > 1 ? "s" : ""} · ${n + 1} players`,
    camera: "Camera",
    paused: "Paused",
    resume: "Resume",
    restart: "Restart round",
    tie: "It's a tie!",
    won: "You win!",
    wins: (name) => `${name} wins!`,
    awards: {
      hits: "Biggest troublemaker",
      revenge: "Biggest grudge",
      throws: "Top thrower",
    },
    room: {
      title: "Room",
      intro: (n) =>
        `2–${n} players · 60 seconds<br>Create a room or enter a friend's code.`,
      code: "Invite code",
      placeholder: "ROOM CODE",
      create: "Create room",
      join: "Join",
      badCode: "Enter the seven-character invite code.",
      noServer: "Open the Bumpo server address to play online.",
      connecting: "Connecting…",
      lost: "Lost connection to the server. Try again in a moment.",
      start: "Start match",
      share: "Share this code with friends at the same address.",
      you: " (you)",
      players: "players",
      taken: (name) => `${name} is already taken. `,
      left: "A player left. ",
      waiting: "Waiting for friends…",
      waitHost: "Waiting for the host to start",
      ready: "Ready to play",
      go: "Go!",
      playing: (name) => `You are ${name} · Grab the crown!`,
      waitRematch: "Waiting for the host to rematch",
    },
    errors: {
      character: "That character is not available.",
      code: "Could not create a code. Try again.",
      missing: "No room with that code.",
      running: "That match has already started.",
      full: "The room is full.",
      busy: "The server is full. Try again later.",
      idle: "The room closed after being quiet for too long.",
      other: "Something went wrong. Try again.",
    },
    keyboard: {
      title: "Play on a laptop",
      text: "Bumpo is played with a keyboard, so touch screens don't work yet.",
      anyway: "I have a keyboard",
    },
    steps: `<ol class="steps">
        <li><b>Grab the crown</b>Touch the crown in the middle of the arena.<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move</span></li>
        <li><b>Hold on to it</b>Whoever holds it longest wins. The last 10 seconds count twice.<span><kbd>Shift</kbd> run <kbd>Space</kbd> jump</span></li>
        <li><b>Go after the holder</b>Slap them, or lift and throw them off the arena. If you get lifted, keep hitting Space.<span><kbd>Left click</kbd> slap <kbd>Hold E</kbd> lift, release to throw</span></li>
        <li><b>Pop the bubbles</b>Inside is a spring glove, a banana peel or rocket boots.<span><kbd>Q</kbd> use</span></li>
      </ol>
      <p>Hold right click and drag to turn the camera. Forgot a key? Press <kbd>H</kbd> while playing.</p>`,
    toMenu: "To the menu ↵",
  },
  id: {
    language: "Bahasa",
    you: "Kamu",
    views: ["Third person", "First person", "Arena"],
    controls: [
      ["W A S D", "gerak"],
      ["Shift", "lari"],
      ["Spasi", "lompat, atau lepas saat diangkat"],
      ["Ctrl / F", "seruduk"],
      ["Klik kiri / J", "tampar"],
      ["Tahan E / K", "angkat, lepas untuk lempar"],
      ["Q", "pakai power-up"],
      ["Klik kanan + geser", "putar kamera"],
      ["V", "ganti kamera"],
      ["+ / −", "zoom"],
    ],
    hints: [
      ["Klik kiri", "tampar"],
      ["Tahan E", "angkat, lepas untuk lempar"],
      ["Spasi", "lompat"],
    ],
    allKeys: "semua tombol",
    powers: [
      null,
      ["Tinju pegas", "pukul dari jauh"],
      ["Kulit pisang", "jatuhkan di belakang"],
      ["Sepatu roket", "lari kencang"],
    ],
    events: {
      glove: () => "Tinju aktif! Lompat atau keluar jalur!",
      escape: (i, j) => `${i} lepas dari ${j}!`,
      payback: (i, j) => `${i} balas ke ${j}`,
      tease: (i, j) => `${i} menjahili ${j}`,
      flung: (i) => `${i} terpental!`,
      lift: (i, j) => `${i} mengangkat ${j}`,
      fall: (i) => `${i} kejeblos!`,
      crown: (i) => `${i} merebut mahkota`,
      slip: (i) => `${i} terpeleset!`,
      leave: (i) => `${i} keluar. Bot menggantikan`,
      back: (i) => `${i} kembali`,
    },
    object: (name) => name,
    news: {
      back: "Esc · Kembali",
      out: (s) => `Kembali dalam ${s}…`,
      kick: "Tekan Spasi terus! ",
      ball: "BOLA! Keluar dari jalur oranye",
      punch: "TINJU! Lompat atau keluar dari jalur merah",
      double: "POIN GANDA! Mahkota dihitung dua kali",
      start: "Rebut mahkota di tengah arena!",
      gift: "Ambil gelembung untuk dapat power-up",
      button: "Injak tombol merah untuk meninju jalur tengah",
      lost: "Koneksi terputus. Menyambung lagi…",
      quit: "Tekan Esc sekali lagi untuk keluar dari ronde",
    },
    home: "Halaman depan",
    returnTo: "Kembali",
    leave: "Keluar",
    cancel: "Batal",
    menu: "Menu",
    rematch: "Rematch",
    replay: "Replay",
    solo: "Main solo ↵",
    online: "Online",
    guide: "Cara main",
    sound: (on) => `Suara ${on ? "aktif" : "mati"}`,
    music: (on) => `Musik ${on ? "aktif" : "mati"}`,
    character: "Karakter",
    opponents: "Bot lawan",
    bots: (n) => `${n} bot · ${n + 1} pemain`,
    camera: "Kamera",
    paused: "Jeda",
    resume: "Lanjut",
    restart: "Ulang ronde",
    tie: "Seri!",
    won: "Kamu juara!",
    wins: (name) => `${name} juara!`,
    awards: {
      hits: "Paling jahil",
      revenge: "Paling dendam",
      throws: "Raja lempar",
    },
    room: {
      title: "Room",
      intro: (n) =>
        `2–${n} pemain · 60 detik<br>Buat room atau masukkan kode dari teman.`,
      code: "Kode undangan",
      placeholder: "KODE ROOM",
      create: "Buat room",
      join: "Gabung",
      badCode: "Masukkan tujuh karakter kode undangan.",
      noServer: "Buka alamat server Bumpo untuk main online.",
      connecting: "Menghubungkan…",
      lost: "Koneksi ke server terputus. Coba lagi sebentar lagi.",
      start: "Mulai pertandingan",
      share: "Bagikan kode ini ke teman di alamat yang sama.",
      you: " (kamu)",
      players: "pemain",
      taken: (name) => `${name} sudah dipakai. `,
      left: "Pemain keluar. ",
      waiting: "Menunggu teman…",
      waitHost: "Menunggu host memulai",
      ready: "Siap bermain",
      go: "Mulai!",
      playing: (name) => `Kamu ${name} · Rebut mahkotanya!`,
      waitRematch: "Menunggu host untuk rematch",
    },
    errors: {
      character: "Karakter tidak tersedia.",
      code: "Kode gagal dibuat. Coba lagi.",
      missing: "Kode tidak ditemukan.",
      running: "Pertandingan sudah dimulai.",
      full: "Room penuh.",
      busy: "Server penuh. Coba lagi nanti.",
      idle: "Room ditutup karena terlalu lama sepi.",
      other: "Ada yang salah. Coba lagi.",
    },
    keyboard: {
      title: "Buka di laptop",
      text: "Bumpo dimainkan dengan keyboard, jadi belum bisa dimainkan lewat layar sentuh.",
      anyway: "Aku punya keyboard",
    },
    steps: `<ol class="steps">
        <li><b>Rebut mahkotanya</b>Sentuh mahkota di tengah arena.<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> gerak</span></li>
        <li><b>Jangan sampai lepas</b>Yang memegang paling lama menang. 10 detik terakhir dihitung dua kali.<span><kbd>Shift</kbd> lari <kbd>Spasi</kbd> lompat</span></li>
        <li><b>Jahili yang pegang</b>Tampar, atau angkat lalu lempar keluar arena. Kalau kamu yang diangkat, tekan Spasi terus.<span><kbd>Klik kiri</kbd> tampar <kbd>Tahan E</kbd> angkat, lepas untuk lempar</span></li>
        <li><b>Ambil gelembung</b>Isinya tinju pegas, kulit pisang, atau sepatu roket.<span><kbd>Q</kbd> pakai</span></li>
      </ol>
      <p>Tahan klik kanan lalu geser untuk memutar kamera. Lupa tombolnya? Tekan <kbd>H</kbd> saat main.</p>`,
    toMenu: "Ke menu ↵",
  },
};
export const languages = { en: "English", id: "Indonesia" };
// The home page stores its language, so the game opens in the same one.
export function preferred() {
  try {
    const saved = localStorage.getItem("bumpo.lang");
    if (Object.hasOwn(words, saved)) return saved;
  } catch {}
  return /^(id|in)\b/i.test(navigator.language) ? "id" : "en";
}
export function remember(lang) {
  try {
    localStorage.setItem("bumpo.lang", lang);
  } catch {}
}
// An event as a sentence. Props and the crown have no name, so they stay quiet.
export function describe(t, [, kind, i, j], name) {
  const who = name(i),
    whom = name(j);
  if (kind !== "glove" && !who) return "";
  return t.events[kind]?.(who, t.object(whom ?? "")) ?? "";
}
