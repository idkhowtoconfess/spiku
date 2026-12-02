/* Spiku - prototipe untuk uji pengguna.
   Data disimpan di database MySQL lewat API PHP (folder api/). */


/* ==========================================================================
   1. Konstanta & helper
   ========================================================================== */
const $ = s => document.querySelector(s);
const I = n => `<i data-lucide="${n}"></i>`;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));


const CATS = ['Fasilitas', 'Akademik', 'Administrasi', 'Layanan kampus', 'Lainnya'];
const STATUS = ['Menunggu', 'Diproses', 'Selesai'];
const DEMO_CODE = '123456';


/* ==========================================================================
   2. Data & state (data diambil dari server lewat api/index.php)
   ========================================================================== */
let db = { me: null, complaints: [], posts: [], notifs: [] };

const me = () => db.me;
const unread = () => db.notifs.filter(n => !n.read).length;

let q = '';
let draft = {};
let expanded = {};
let photos = [];
let replyTo = null;

/* Kirim aksi ke server. Selalu mengembalikan { ok, error?, ... } */
async function api(action, data = {}) {
  try {
    const res = await fetch('api/index.php', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...data })
    });
    return await res.json();
  } catch {
    return { ok: false, error: 'Tidak bisa terhubung ke server. Coba lagi.' };
  }
}

/* Ambil ulang semua data milik pengguna yang sedang login */
async function refresh() {
  try {
    const res = await fetch('api/index.php?action=state', { credentials: 'same-origin' });
    const data = await res.json();
    if (data.ok) db = data;
  } catch {
    toast('Tidak bisa terhubung ke server.');
  }
}

const fail = r => toast(r.error || 'Terjadi kesalahan. Coba lagi.');


/* ==========================================================================
   3. Util UI
   ========================================================================== */
function toast(t) {
  const e = $('#toast');
  e.textContent = t;
  e.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => e.classList.remove('show'), 2600);
}

const icons = () => window.lucide && lucide.createIcons();

const modal = h => {
  $('#modal').innerHTML = h;
  icons();
};

const closeModal = () => {
  $('#modal').innerHTML = '';
};

const go = h => {
  location.hash = h;
};

function pwField(id, ph) {
  return `
    <div class="in">
      ${I('lock')}
      <input id="${id}" type="password" placeholder="${ph}" autocomplete="off">
      <button type="button" class="ib" data-act="eye" aria-label="Tampilkan kata sandi">${I('eye')}</button>
    </div>`;
}

const field = (label, inner, req) => `
  <div class="f">
    <label>${label}${req ? '<i>*</i>' : ''}</label>
    ${inner}
  </div>`;

const avatar = () => `<div class="av">${I('circle-user-round')}</div>`;


/* ==========================================================================
   4. Layout (shell, hero, tombol kembali)
   ========================================================================== */
function shell(body, cur) {
  const nav = (to, ic, t) => `
    <button class="nav ${cur === to ? 'cur' : ''}" data-act="go" data-to="#/${to}">
      ${I(ic)}<span>${t}</span>
    </button>`;

  return `
    <div class="shell">
      <div class="scroll">${body}</div>

      <div class="scrim" data-act="menu"></div>

      <aside class="drawer" aria-label="Menu">
        <img src="assets/logo.png" alt="spiku">
        <p>Platform Pengaduan dan Diskusi Mahasiswa</p>
        ${nav('pengaduan', 'clipboard-list', 'Board Pengaduan')}
        ${nav('diskusi', 'messages-square', 'Board Diskusi')}
        ${nav('profil', 'user-round', 'Profil')}
        <button class="btn red" data-act="logout">Keluar</button>
      </aside>
    </div>`;
}

function hero(search, plain) {
  const n = unread();

  return `
    <div class="hero ${plain ? 'plain' : ''}">
      <div class="bar">
        <button class="ib" data-act="menu" aria-label="Buka menu">${I('menu')}</button>
        <img class="hl" src="assets/logo-white.png" alt="spiku">
        <button class="ib" data-act="go" data-to="#/notif" aria-label="Notifikasi">
          ${I('bell')}${n ? `<b class="dot">${n}</b>` : ''}
        </button>
      </div>
      ${search ? `
        <div class="search">
          ${I('search')}
          <input id="q" placeholder="Cari..." value="${esc(q)}">
        </div>` : ''}
    </div>`;
}

const backHead = (t, to) => `
  <div class="back">
    <button class="ib" data-act="back" data-to="${to || ''}" aria-label="Kembali">${I('arrow-left')}</button>
    <span>${t}</span>
  </div>`;


/* ==========================================================================
   5. Layar: autentikasi
   ========================================================================== */
function vLogin() {
  return `
    <div class="auth">
      <img src="assets/logo.png" alt="spiku">
      <h1>Selamat datang kembali</h1>
      <p class="sub2">Masuk dengan emailmu untuk melanjutkan</p>

      <form data-form="login" novalidate>
        ${field('Email', `
          <div class="in">
            ${I('mail')}
            <input id="email" type="email" placeholder="nama@email.com" autocomplete="email">
          </div>`)}
        ${field('Kata sandi', pwField('pass', 'Masukkan kata sandi'))}
        <div id="err" class="err" hidden></div>

        <div class="row">
          <label><input type="checkbox" id="rem">Ingat saya</label>
          <a class="lnk" href="#/lupa">Lupa kata sandi?</a>
        </div>

        <button class="btn">Masuk</button>
      </form>

      <div class="note">
        ${I('shield-check')}
        <span>Email dipakai untuk verifikasi. Di dalam Spiku, kamu tetap bisa memilih tampil anonim.</span>
      </div>

      <div class="foot">Belum punya akun? <a class="lnk" href="#/daftar">Daftar</a></div>
    </div>`;
}

function vDaftar() {
  return `
    <div class="auth">
      <img src="assets/logo.png" alt="spiku">
      <h1>Daftar dan bersuaralah</h1>
      <p class="sub2">Gunakan email aktifmu. Satu akun untuk aduan dan diskusi</p>

      <form data-form="daftar" novalidate>
        ${field('Username', `
          <div class="in">
            ${I('user-round')}
            <input id="user" placeholder="Harus kami panggil apa kamu" value="${esc(draft.user)}">
          </div>`)}
        ${field('Email', `
          <div class="in">
            ${I('mail')}
            <input id="email" type="email" placeholder="nama@email.com" value="${esc(draft.email)}">
          </div>`)}
        ${field('Kata sandi', pwField('pass', 'Minimal 8 karakter'))}

        <label class="chk">
          <input type="checkbox" id="agree" ${draft.agree ? 'checked' : ''}>
          <span>Saya menyetujui <a href="#/syarat" data-act="keep">Syarat dan Ketentuan</a> yang berlaku</span>
        </label>

        <div id="err" class="err" hidden></div>
        <button class="btn">Daftar</button>
      </form>

      <div class="foot">Sudah punya akun? <a class="lnk" href="#/login">Masuk</a></div>
    </div>`;
}

const vSyarat = () => `
  <div class="auth tight">
    <div class="back" style="padding-left:0">
      <button class="ib" data-act="go" data-to="#/daftar" aria-label="Kembali">${I('arrow-left')}</button>
      <span>Kembali</span>
    </div>

    <h1 style="margin-top:14px">Syarat dan Ketentuan</h1>
    <div class="terms">Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua</div>
    <button class="btn" data-act="agree">Daftar</button>
  </div>`;

const vLupa = () => `
  <div class="auth tight">
    <div class="back" style="padding-left:0">
      <button class="ib" data-act="go" data-to="#/login" aria-label="Kembali">${I('arrow-left')}</button>
      <span>Kembali</span>
    </div>

    <h1 style="margin-top:14px">Atur ulang kata sandi</h1>
    <p class="sub2">Masukkan dan verifikasi email dari akun lama</p>

    <form data-form="lupa" novalidate>
      ${field('Email', `
        <div class="in">
          ${I('mail')}
          <input id="email" type="email" placeholder="nama@email.com">
          <button type="button" class="mini" data-act="kode">Dapatkan kode</button>
        </div>`)}
      ${field('Kode verifikasi', `
        <div class="in">
          ${I('mail')}
          <input id="code" inputmode="numeric" placeholder="Masukkan kode verifikasi">
          <span id="ck" style="color:var(--green)"></span>
        </div>`)}
      ${field('Kata sandi baru', pwField('pass', 'Minimal 8 karakter'))}

      <div id="err" class="err" hidden></div>
      <button class="btn">Perbarui</button>
    </form>
  </div>`;


/* ==========================================================================
   6. Layar: Board Pengaduan
   ========================================================================== */
function complaintItem(c) {
  const long = c.text.length > 110 && !expanded[c.id];

  const txt = long
    ? esc(c.text.slice(0, 105)) + '… <button class="more" data-act="more" data-id="' + c.id + '">baca selengkapnya</button>'
    : esc(c.text);

  const imgs = c.photos.length
    ? `<div class="imgs">${c.photos.map(p => p === 'ph' ? '<div></div>' : `<img src="${p}" alt="Foto aduan">`).join('')}</div>`
    : '';

  return `
    <article class="item">
      <div class="who">
        ${c.anon ? 'Anonim' : esc(c.name)}
        <span class="badge b${c.status}">${STATUS[c.status]}</span>
      </div>
      <div class="ttl">${txt}</div>
      ${imgs}
      <div class="meta">${esc(c.cat)}${c.loc ? ' · ' + esc(c.loc) : ''}</div>
    </article>`;
}

const listPengaduan = () => {
  const r = db.complaints.filter(c =>
    c.pub === 'publik' && (c.text + c.name + c.cat).toLowerCase().includes(q.toLowerCase())
  );

  return r.length
    ? r.map(complaintItem).join('')
    : `<div class="empty">Belum ada pengaduan yang cocok. Coba kata kunci lain atau buat pengaduan baru.</div>`;
};

const vPengaduan = () => shell(`
  ${hero(true)}
  <div class="head">
    <h1>Board<br>Pengaduan</h1>
    <button class="add" data-act="go" data-to="#/pengaduan/baru">
      <span>${I('plus')}</span>Buat pengaduan
    </button>
  </div>
  <div id="list">${listPengaduan()}</div>`, 'pengaduan');

function vBaru() {
  const u = me();

  return shell(`
    ${backHead('Pengaduan', '#/pengaduan')}

    <form class="pg" data-form="aduan" novalidate>
      <h1>Formulir<br>Pengaduan</h1>

      <label class="chk" style="margin-top:-8px"><input type="checkbox" id="anon">Anonim</label>

      ${field('Nama', `
        <div class="in">
          <input id="nama" placeholder="Nama lengkap kamu..." value="${esc(u.name)}">
        </div>`)}

      ${field('Kategori', `
        <div class="in">
          <select id="cat">
            <option value="">Pilih kategori</option>
            ${CATS.map(c => `<option>${c}</option>`).join('')}
          </select>
        </div>`, 1)}

      ${field('Isi Aduan', `
        <div class="in ta">
          <textarea id="isi" placeholder="Jelaskan apa yang terjadi..."></textarea>
        </div>`, 1)}

      ${field('Unggah foto', `
        <button type="button" class="up" data-act="pick">
          ${I('upload')}<span>Unggah dari perangkat (maks. 2 foto)</span>
        </button>
        <input type="file" id="file" accept="image/*" multiple hidden>
        <div class="prev" id="prev"></div>`)}

      ${field('Metode publikasi', `
        <div class="in">
          <select id="pub">
            <option value="">Pilih metode</option>
            <option value="publik">Publik (tampil di board)</option>
            <option value="privat">Privat (hanya pengelola)</option>
          </select>
        </div>`, 1)}

      ${field('Lokasi', `
        <div class="in">
          <input id="loc" placeholder="Lokasi yang harus kami periksa...">
        </div>`)}

      <div id="err" class="err" hidden></div>
      <button class="btn">Kirim pengaduan</button>
    </form>`);
}


/* ==========================================================================
   7. Layar: Board Diskusi
   ========================================================================== */
const postCard = p => `
  <article class="post" data-act="go" data-to="#/post/${p.id}">
    <div class="pu">${avatar()}${esc(p.name)}</div>
    <div class="pt">${esc(p.text)}</div>
    <div class="act">
      <span style="display:flex;gap:6px;align-items:center">${I('message-circle')}${p.replies.length}</span>
      <button data-act="like" data-id="${p.id}" class="${p.likes.includes(me().id) ? 'on' : ''}" aria-label="Suka">${I('thumbs-up')}${p.likes.length}</button>
    </div>
  </article>`;

const listDiskusi = () => {
  const r = db.posts.filter(p => (p.text + p.name).toLowerCase().includes(q.toLowerCase()));

  return r.length
    ? r.map(postCard).join('')
    : `<div class="empty">Belum ada postingan yang cocok. Mulai diskusi baru lewat tombol di atas.</div>`;
};

const vDiskusi = () => shell(`
  ${hero(true)}
  <div class="head">
    <h1>Board<br>Diskusi</h1>
    <button class="add" data-act="go" data-to="#/diskusi/baru">
      <span>${I('plus')}</span>Posting sesuatu
    </button>
  </div>
  <div id="list">${listDiskusi()}</div>`, 'diskusi');

const vPostBaru = () => shell(`
  ${backHead('Postingan', '#/diskusi')}

  <form class="pg" data-form="post">
    <div class="pu" style="margin:10px 0 16px">${avatar()}${esc(me().name)}</div>

    <div class="in ta">
      <textarea id="isi" style="min-height:200px" placeholder="Apa yang kamu pikirkan..."></textarea>
    </div>

    <div id="err" class="err" hidden style="margin-top:8px"></div>
    <button class="btn" style="margin-top:20px">Post</button>
  </form>`);

function replyHtml(r, post, child) {
  const liked = r.likes.includes(me().id);
  const n = post.replies.filter(x => x.parent === r.id).length;

  return `
    <div class="rp ${child ? 'sub' : ''}">
      ${avatar()}
      <div class="rb">
        <b>${esc(r.name)}</b>
        <p>${esc(r.text)}</p>
        <div class="act">
          <button data-act="reply" data-id="${r.parent || r.id}" aria-label="Balas">${I('message-circle')}${n}</button>
          <button data-act="likeR" data-id="${r.id}" data-post="${post.id}" class="${liked ? 'on' : ''}" aria-label="Suka">${I('thumbs-up')}${r.likes.length}</button>
        </div>
      </div>
    </div>`;
}

function vPost(id) {
  const p = db.posts.find(x => x.id === id);
  if (!p) return vDiskusi();

  const tops = p.replies.filter(r => !r.parent);

  const body = tops.map(r => {
    const kids = p.replies.filter(x => x.parent === r.id);
    const open = expanded[r.id];

    return replyHtml(r, p)
      + (open ? kids : kids.slice(0, 1)).map(k => replyHtml(k, p, 1)).join('')
      + (kids.length > 1 && !open
        ? `<button class="link" data-act="moreR" data-id="${r.id}">Balasan lainnya</button>`
        : '');
  }).join('');

  return shell(`
    ${backHead('Postingan', '#/diskusi')}

    <div class="pg" style="padding-top:14px">
      <div class="pu">${avatar()}${esc(p.name)}</div>
      <div class="pt">${esc(p.text)}</div>
      <div class="act">
        <span style="display:flex;gap:6px;align-items:center">${I('message-circle')}${p.replies.length}</span>
        <button data-act="like" data-id="${p.id}" class="${p.likes.includes(me().id) ? 'on' : ''}" aria-label="Suka">${I('thumbs-up')}${p.likes.length}</button>
      </div>

      <button class="reply-bar" data-act="reply" data-id="">${I('plus')}Posting balasan...</button>
      <div class="lbl">Balasan</div>
      ${body || '<div class="meta">Belum ada balasan. Jadilah yang pertama.</div>'}
    </div>`);
}


/* ==========================================================================
   8. Layar: Notifikasi & Profil
   ========================================================================== */
function vNotif() {
  const ns = db.notifs;

  const list = ns.length
    ? ns.map(n => `
        <button class="nt ${n.read ? 'read' : ''}" data-act="notif" data-id="${n.id}">${esc(n.text)}</button>`).join('')
    : '<div class="empty">Belum ada notifikasi.</div>';

  const html = `
    <div class="back">
      <button class="ib" data-act="back" data-to="#/pengaduan" aria-label="Kembali">${I('arrow-left')}</button>
      <span>Kembali</span>
    </div>
    <div class="pg"><h1>Notifikasi</h1></div>
    ${list}`;

  return shell(html);
}

function vProfil() {
  const u = me();
  const mine = db.complaints.filter(c => c.by === u.id);

  const cards = mine.map(c => `
    <div class="card">
      <div class="t">
        Aduan ${c.ticket}
        <button data-act="delC" data-id="${c.id}" aria-label="Hapus aduan">${I('trash-2')}</button>
      </div>

      <div class="pbar">
        <i style="width:${c.status * 50}%"></i>
        ${[0, 1, 2].map(i => `<b class="${i <= c.status ? 'on' : ''}" style="left:${i * 50}%"></b>`).join('')}
      </div>

      <div class="pl"><span>Menunggu</span><span>Diproses</span><span>Selesai</span></div>

      ${c.status < 2
        ? `<button class="sim" data-act="sim" data-id="${c.id}">Simulasi: naikkan status (untuk uji coba)</button>`
        : ''}
    </div>`).join('');

  return shell(`
    ${hero(false, true)}

    <div class="prof">
      <div class="avb">
        ${u.photo ? `<img src="${u.photo}" alt="Foto profil">` : I('circle-user-round')}
        <button type="button" class="edit" data-act="pickAvatar" aria-label="Ubah foto profil">${I('pencil')}</button>
      </div>
      <input type="file" id="avatarFile" accept="image/*" hidden>

      <div class="pn">
        ${esc(u.name)}
        <button class="ib" data-act="rename" aria-label="Ubah nama">${I('pencil-line')}</button>
      </div>
      ${u.photo ? `<button class="sim" data-act="delPhoto" style="margin:-6px 0 0">Hapus foto profil</button>` : ''}
    </div>

    <div class="sec">${I('square-pen')}Semua Pengaduan</div>
    ${cards || '<div class="empty" style="padding-top:10px">Kamu belum membuat pengaduan.</div>'}

    <div style="height:40px"></div>`, 'profil');
}


/* ==========================================================================
   9. Router
   ========================================================================== */
function render() {
  const h = location.hash || '#/login';
  const r = h.replace('#/', '').split('/');
  const pub = ['login', 'daftar', 'lupa', 'syarat'];

  if (!me() && !pub.includes(r[0])) return go('#/login');
  if (me() && pub.includes(r[0])) return go('#/pengaduan');

  q = '';
  photos = [];

  const m = {
    login: vLogin,
    daftar: vDaftar,
    lupa: vLupa,
    syarat: vSyarat,
    pengaduan: () => r[1] === 'baru' ? vBaru() : vPengaduan(),
    diskusi: () => r[1] === 'baru' ? vPostBaru() : vDiskusi(),
    post: () => vPost(r[1]),
    notif: vNotif,
    profil: vProfil
  };

  $('#app').innerHTML = (m[r[0]] || vLogin)();
  icons();
}

addEventListener('hashchange', () => {
  closeModal();
  refresh().then(render);
});


/* ==========================================================================
   10. Aksi & helper
   ========================================================================== */
const showErr = m => {
  const e = $('#err');
  if (e) {
    e.textContent = m;
    e.hidden = false;
  }
};

/* Kompres foto: sisi terpanjang maks. 800px, JPEG kualitas 0.7 */
const shot = (file, max = 800) => new Promise(res => {
  const fr = new FileReader();

  fr.onload = () => {
    const im = new Image();

    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = im.width * k;
      c.height = im.height * k;
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', .7));
    };

    im.src = fr.result;
  };

  fr.readAsDataURL(file);
});

function replyModal(parent) {
  replyTo = parent || null;

  modal(`
    <div class="mb dark">
      <div><button class="ib" data-act="close" aria-label="Tutup">${I('x')}</button></div>
      <textarea id="rtxt" placeholder="Tambahkan balasan..." autofocus></textarea>
      <button class="ib send" data-act="sendR" aria-label="Kirim balasan">${I('send')}</button>
    </div>`);

  setTimeout(() => $('#rtxt')?.focus(), 50);
}


/* ==========================================================================
   11. Event: klik
   ========================================================================== */
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]');
  if (!t) return;

  const a = t.dataset.act;
  const id = t.dataset.id;
  const u = me();

  /* --- navigasi & UI umum --- */
  if (a === 'go') return go(t.dataset.to);
  if (a === 'back') return t.dataset.to ? go(t.dataset.to) : history.back();
  if (a === 'menu') return $('.shell')?.classList.toggle('open');
  if (a === 'close') return closeModal();

  if (a === 'eye') {
    const i = t.parentElement.querySelector('input');
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    t.innerHTML = I(show ? 'eye-off' : 'eye');
    return icons();
  }

  /* --- daftar & lupa sandi --- */
  if (a === 'keep') {
    draft = {
      user: $('#user').value,
      email: $('#email').value,
      agree: $('#agree').checked
    };
    return;
  }

  if (a === 'agree') {
    draft.agree = true;
    return go('#/daftar');
  }

  if (a === 'kode') {
    const em = $('#email').value.trim().toLowerCase();
    const r = await api('checkEmail', { email: em });
    if (!r.ok) return fail(r);
    if (!r.exists) return showErr('Email belum terdaftar. Periksa lagi atau daftar akun baru.');

    $('#err').hidden = true;
    return toast('Kode verifikasi terkirim. (Uji coba: ' + DEMO_CODE + ')');
  }

  /* --- logout --- */
  if (a === 'logout') {
    return modal(`
      <div class="mb">
        <h2>Yakin ini keluar?</h2>
        <div class="two">
          <button data-act="doLogout" style="color:var(--red)">Ya</button>
          <button data-act="close">Batal</button>
        </div>
      </div>`);
  }

  if (a === 'doLogout') {
    await api('logout');
    closeModal();
    return go('#/login');
  }

  /* --- baca selengkapnya --- */
  if (a === 'more') {
    expanded[id] = 1;
    $('#list').innerHTML = listPengaduan();
    return icons();
  }

  if (a === 'moreR') {
    expanded[id] = 1;
    return render();
  }

  if (a === 'pick') return $('#file').click();

  /* --- like --- */
  if (a === 'like') {
    e.stopPropagation();

    const r = await api('likePost', { id });
    if (!r.ok) return fail(r);
    await refresh();

    if (location.hash.startsWith('#/post')) return render();

    $('#list').innerHTML = listDiskusi();
    return icons();
  }

  if (a === 'likeR') {
    const r = await api('likeReply', { id });
    if (!r.ok) return fail(r);
    await refresh();
    return render();
  }

  /* --- balasan --- */
  if (a === 'reply') return replyModal(id);

  if (a === 'sendR') {
    const v = $('#rtxt').value.trim();
    if (!v) return toast('Tulis balasanmu dulu.');

    const r = await api('createReply', {
      post: location.hash.split('/')[2],
      text: v,
      parent: replyTo
    });
    if (!r.ok) return fail(r);

    await refresh();
    closeModal();
    render();
    return toast('Balasan terkirim.');
  }

  /* --- notifikasi --- */
  if (a === 'notif') {
    const n = db.notifs.find(x => x.id === id);
    await api('readNotif', { id });
    return go(n && n.link && n.link.startsWith('#/post') ? n.link : '#/profil');
  }

  /* --- status & hapus pengaduan --- */
  if (a === 'sim') {
    const r = await api('advanceStatus', { id });
    if (!r.ok) return fail(r);

    await refresh();
    render();
    return toast('Status diperbarui. Cek ikon lonceng.');
  }

  if (a === 'delC') {
    return modal(`
      <div class="mb">
        <h2>Hapus pengaduan ini?</h2>
        <div class="two">
          <button data-act="doDel" data-id="${id}" style="color:var(--red)">Ya</button>
          <button data-act="close">Batal</button>
        </div>
      </div>`);
  }

  if (a === 'doDel') {
    const r = await api('deleteComplaint', { id });
    if (!r.ok) return fail(r);

    await refresh();
    closeModal();
    render();
    return toast('Pengaduan dihapus.');
  }

  /* --- ubah nama --- */
  if (a === 'rename') {
    modal(`
      <div class="mb">
        <h2>Ubah nama</h2>
        <input class="nm" id="nn" value="${esc(u.name)}" maxlength="40">
        <div class="two">
          <button data-act="doRename" style="color:var(--blue)">Simpan</button>
          <button data-act="close">Batal</button>
        </div>
      </div>`);
    return setTimeout(() => $('#nn').select(), 50);
  }

  if (a === 'doRename') {
    const v = $('#nn').value.trim();
    if (!v) return;

    const r = await api('rename', { name: v });
    if (!r.ok) return fail(r);

    await refresh();
    closeModal();
    return render();
  }

  /* --- foto profil --- */
  if (a === 'pickAvatar') return $('#avatarFile').click();

  if (a === 'delPhoto') {
    return modal(`
      <div class="mb">
        <h2>Hapus foto profil?</h2>
        <div class="two">
          <button data-act="doDelPhoto" style="color:var(--red)">Ya</button>
          <button data-act="close">Batal</button>
        </div>
      </div>`);
  }

  if (a === 'doDelPhoto') {
    const r = await api('deletePhoto');
    if (!r.ok) return fail(r);

    await refresh();
    closeModal();
    render();
    return toast('Foto profil dihapus.');
  }
});


/* ==========================================================================
   12. Event: input & change
   ========================================================================== */
document.addEventListener('input', e => {
  if (e.target.id === 'q') {
    q = e.target.value;
    const l = $('#list');
    l.innerHTML = location.hash.includes('diskusi') ? listDiskusi() : listPengaduan();
    icons();
  }

  if (e.target.id === 'anon') {
    const n = $('#nama');
    n.disabled = e.target.checked;
    n.style.opacity = e.target.checked ? .4 : 1;
  }

  if (e.target.id === 'code') {
    $('#ck').innerHTML = e.target.value === DEMO_CODE ? I('circle-check') : '';
    icons();
  }
});

document.addEventListener('change', async e => {
  if (e.target.id === 'anon') {
    $('#nama').disabled = e.target.checked;
  }

  if (e.target.id === 'avatarFile') {
    const f = e.target.files[0];
    if (!f) return;

    const r = await api('setPhoto', { photo: await shot(f, 400) });
    if (!r.ok) return fail(r);

    await refresh();
    render();
    toast('Foto profil diperbarui.');
  }

  if (e.target.id === 'file') {
    photos = await Promise.all([...e.target.files].slice(0, 2).map(f => shot(f)));
    $('#prev').innerHTML = photos.map(p => `<img src="${p}" alt="Pratinjau foto">`).join('');
  }
});


/* ==========================================================================
   13. Event: submit form
   ========================================================================== */
document.addEventListener('submit', async e => {
  e.preventDefault();

  const f = e.target.dataset.form;
  const v = id => ($('#' + id)?.value || '').trim();

  /* --- login --- */
  if (f === 'login') {
    if (!v('email') || !v('pass')) return showErr('Isi email dan kata sandi dulu.');

    const r = await api('login', {
      email: v('email'),
      pass: v('pass'),
      remember: $('#rem').checked
    });
    if (!r.ok) return showErr(r.error);

    return go('#/pengaduan');
  }

  /* --- daftar --- */
  if (f === 'daftar') {
    const em = v('email').toLowerCase();

    if (!v('user')) return showErr('Isi username dulu.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return showErr('Format email belum benar.');
    if (v('pass').length < 8) return showErr('Kata sandi minimal 8 karakter.');
    if (!$('#agree').checked) return showErr('Centang Syarat dan Ketentuan untuk melanjutkan.');

    const r = await api('register', { user: v('user'), email: em, pass: v('pass') });
    if (!r.ok) return showErr(r.error);

    draft = {};
    toast('Akun berhasil dibuat.');
    return go('#/pengaduan');
  }

  /* --- lupa kata sandi --- */
  if (f === 'lupa') {
    const r = await api('resetPassword', {
      email: v('email'),
      code: v('code'),
      pass: v('pass')
    });
    if (!r.ok) return showErr(r.error);

    modal(`
      <div class="mb ok">
        ${I('check')}
        <h2 style="margin:0;font-size:26px">Kata sandi berhasil diperbarui</h2>
      </div>`);

    return setTimeout(() => {
      closeModal();
      go('#/login');
    }, 1800);
  }

  /* --- buat pengaduan --- */
  if (f === 'aduan') {
    const anon = $('#anon').checked;

    if (!anon && !v('nama')) return showErr('Isi nama atau pilih Anonim.');
    if (!v('cat')) return showErr('Pilih kategori dulu.');
    if (!v('isi')) return showErr('Jelaskan apa yang terjadi di Isi Aduan.');
    if (!v('pub')) return showErr('Pilih metode publikasi.');

    const pub = v('pub');
    const r = await api('createComplaint', {
      anon,
      name: v('nama'),
      cat: v('cat'),
      text: v('isi'),
      pub,
      loc: v('loc'),
      photos
    });
    if (!r.ok) return showErr(r.error);

    toast(pub === 'publik'
      ? 'Pengaduan terkirim.'
      : 'Pengaduan terkirim secara privat. Pantau di Profil.');
    return go(pub === 'publik' ? '#/pengaduan' : '#/profil');
  }

  /* --- posting diskusi --- */
  if (f === 'post') {
    if (!v('isi')) return showErr('Tulis sesuatu dulu sebelum posting.');

    const r = await api('createPost', { text: v('isi') });
    if (!r.ok) return showErr(r.error);

    toast('Postingan terkirim.');
    return go('#/diskusi');
  }
});


/* ==========================================================================
   14. Mulai
   ========================================================================== */
refresh().then(() => {
  if (location.hash) render();
  else go('#/login');
});