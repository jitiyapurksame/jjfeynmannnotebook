/* Captain's Gallery: private picture gallery for J.J.'s Ship Log.
   Separate file on purpose. It has its OWN IndexedDB ('shiplog-gallery'), so pictures never touch the
   Lifeboat code or the main app's data. index.html hands over helpers through window.Gallery.page(API). */
(function () {
  const MAX = 100, WARN = 80, DEFC = ['Birds', 'Games', 'My creations'];
  const RULES = { mine: 'I own it', online: 'Private use only', game: 'Private use only', unk: 'Unknown, so private' };
  const COVER = `<svg viewBox="0 0 400 140" width="100%" style="display:block" role="img" aria-label="An ocean liner sailing at sunset"><rect width="400" height="140" fill="#F2B880"/><rect width="400" height="60" fill="#E9A06A"/><circle cx="318" cy="72" r="28" fill="#FFE9A8"/><rect y="92" width="400" height="48" fill="#2F6F73"/><rect y="114" width="400" height="26" fill="#173A5C"/><path d="M60 92 L300 92 L280 114 L82 114 Z" fill="#B5412F"/><path d="M66 100 L296 100" stroke="#F3EAD3" stroke-width="3"/><rect x="104" y="72" width="150" height="20" fill="#F3EAD3"/><g fill="#C9A24B"><rect x="132" y="52" width="22" height="22"/><rect x="170" y="52" width="22" height="22"/><rect x="208" y="52" width="22" height="22"/></g><g fill="#0E2238"><rect x="132" y="52" width="22" height="5"/><rect x="170" y="52" width="22" height="5"/><rect x="208" y="52" width="22" height="5"/></g><path d="M143 48 q-10 -12 4 -20 M181 48 q-10 -12 4 -20" stroke="#F3EAD3" stroke-width="4" fill="none" opacity=".6"/><g fill="#173A5C"><circle cx="116" cy="82" r="3"/><circle cx="134" cy="82" r="3"/><circle cx="152" cy="82" r="3"/><circle cx="170" cy="82" r="3"/><circle cx="188" cy="82" r="3"/><circle cx="206" cy="82" r="3"/><circle cx="224" cy="82" r="3"/><circle cx="242" cy="82" r="3"/></g><path d="M0 122 q20 -8 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#F3EAD3" stroke-width="2" fill="none" opacity=".7"/><path d="M40 30 q6 -8 12 0 q6 -8 12 0 M350 24 q5 -7 10 0 q5 -7 10 0" stroke="#F3EAD3" stroke-width="2.5" fill="none"/></svg>`;

  let A, box, db = null, mem = false, M = { pics: new Map(), meta: new Map() };
  let P = [], cabs = DEFC.slice(), gcount = 0, loaded = false, busy = false;
  let st = { v: 'grid', f: 'all', a: {}, id: null }, urls = {};

  /* ---- storage (own database, in-memory fallback if IndexedDB is blocked) ---- */
  const open = () => new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('storage timed out')), 10000);
    try {
      const r = indexedDB.open('shiplog-gallery', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('pics', { keyPath: 'id' }); r.result.createObjectStore('meta', { keyPath: 'k' }); };
      r.onsuccess = () => { clearTimeout(to); db = r.result; res(); };
      r.onerror = () => { clearTimeout(to); rej(r.error); };
    } catch (e) { clearTimeout(to); rej(e); }
  });
  const warn = m => window.ShipWarn && window.ShipWarn(m);
  const txOnce = (s, m, f) => new Promise((res, rej) => {
    const t = db.transaction(s, m), q = f(t.objectStore(s));
    t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('Storage is full'));
  });
  const tx = async (s, m, f) => {
    try {
      try { return await txOnce(s, m, f); }
      catch (e) { if (!e || !['InvalidStateError', 'UnknownError', 'TransactionInactiveError'].includes(e.name)) throw e; await open(); return await txOnce(s, m, f); }
    } catch (e) { if (m === 'readwrite') warn(); throw e; }
  };
  const getAll = s => mem ? Promise.resolve([...M[s].values()]) : tx(s, 'readonly', o => o.getAll());
  const put = (s, v) => mem ? (M[s].set(v.k || v.id, v), Promise.resolve()) : tx(s, 'readwrite', o => o.put(v));
  const del = (s, id) => mem ? (M[s].delete(id), Promise.resolve()) : tx(s, 'readwrite', o => o.delete(id));
  const meta = async (k, d) => { const r = mem ? M.meta.get(k) : await tx('meta', 'readonly', o => o.get(k)); return r ? r.v : d; };
  const setM = (k, v) => put('meta', { k, v });
  async function load() {
    try { await open(); } catch (e) { mem = true; warn('The gallery storage did not open, so new pictures will NOT be saved. Close the app and open it again.'); }
    P = (await getAll('pics')).sort((a, b) => b.at - a.at);
    cabs = await meta('cabs', DEFC.slice()); gcount = await meta('gcount', 0); loaded = true;
  }

  /* ---- pictures: always re-encoded to a small JPEG (this also removes GPS/EXIF data) ---- */
  const loadImg = u => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That picture could not be opened')); i.src = u; });
  async function toJpeg(img, w0, h0) {
    const k = Math.min(1, 1280 / Math.max(w0, h0)), w = Math.round(w0 * k), hh = Math.round(h0 * k), c = document.createElement('canvas');
    c.width = w; c.height = hh; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh); x.drawImage(img, 0, 0, w, hh);
    return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not shrink the picture')), 'image/jpeg', 0.82));
  }
  const fromFile = async f => { const u = URL.createObjectURL(f); try { const i = await loadImg(u); return await toJpeg(i, i.naturalWidth || 800, i.naturalHeight || 600); } finally { URL.revokeObjectURL(u); } };
  const fromDrawing = async d => toJpeg(await loadImg(A.svgUrl(d.scene)), 1200, 900);
  const url = p => urls[p.id] || (urls[p.id] = URL.createObjectURL(p.blob));
  const badge = p => p.src === 'mine' ? (p.kind === 'draw' ? '🛠️ I made it' : '⚓ I took it') : p.src === 'online' ? '🧭 Found online' : p.src === 'game' ? '🎮 Screenshot' : '❓ Unknown';

  /* ---- tiny ZIP writer (no compression) so one file can go to Google Drive / Files ---- */
  const crc = b => { const t = crc.t || (crc.t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; })); let r = -1; for (let i = 0; i < b.length; i++) r = t[(r ^ b[i]) & 255] ^ (r >>> 8); return (r ^ -1) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), out = [], cd = []; let off = 0;
    for (const f of files) {
      const nb = enc.encode(f.n), c = crc(f.d), l = new DataView(new ArrayBuffer(30));
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint16(12, 33, true);
      l.setUint32(14, c, true); l.setUint32(18, f.d.length, true); l.setUint32(22, f.d.length, true); l.setUint16(26, nb.length, true);
      const e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(14, 33, true);
      e.setUint32(16, c, true); e.setUint32(20, f.d.length, true); e.setUint32(24, f.d.length, true); e.setUint16(28, nb.length, true); e.setUint32(42, off, true);
      out.push(l.buffer, nb, f.d); cd.push(e.buffer, nb); off += 30 + nb.length + f.d.length;
    }
    const cs = cd.reduce((a, x) => a + (x.byteLength || x.length), 0), z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, files.length, true); z.setUint16(10, files.length, true); z.setUint32(12, cs, true); z.setUint32(16, off, true);
    return [...out, ...cd, z.buffer];
  }

  /* ---- actions ---- */
  const repaint = () => { if (box && box.isConnected) A.fill(box, view()); };
  const goV = (v, id) => { st.v = v; if (id !== undefined) st.id = id; if (v === 'add') st.a = { cab: cabs.includes(st.f) ? st.f : null }; repaint(); window.scrollTo(0, 0); };
  const cur = () => P.find(p => p.id === st.id);
  const full = () => A.say('Your gallery is full (' + MAX + ' pictures). Export your pictures to Google Drive, then throw some overboard to make room.');

  async function save() {
    const a = st.a;
    if (busy) return; if (P.length >= MAX) return full();
    busy = true;
    try {
      const p = { id: A.uid(), title: 'Picture ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), blob: a.blob, src: a.src, who: (a.url || '').trim(), kind: a.from === 'draw' ? 'draw' : 'photo', cab: a.cab || null, fav: 0, at: Date.now() };
      await put('pics', p); P.unshift(p);
      let tl = '';
      if (gcount < MAX) { gcount++; await setM('gcount', gcount); tl = (await A.award(p.src === 'mine' ? { miles: 2, coal: 2 } : p.src === 'unk' ? { miles: 1 } : { miles: 2, coal: 3 })) || ''; }
      A.toast('Stowed in ' + (p.cab ? 'the ' + p.cab + ' cabin' : 'the Cargo Hold') + ' ⚓' + tl, 2600); st.f = p.cab || 'hold'; goV('grid');
    } catch (e) { A.say('The picture could not be stowed: ' + e.message + '. If the iPad is full, export and throw some pictures overboard.'); }
    busy = false;
  }
  async function pickFile(f) {
    if (!f) return; st.a.from = st.a.from || 'photos';
    try { A.toast('Getting the picture ready…'); st.a.blob = await fromFile(f); repaint(); } catch (e) { A.say(e.message); }
  }
  async function pickDrawing(d) { try { st.a.blob = await fromDrawing(d); repaint(); } catch (e) { A.say('That drawing could not be opened: ' + e.message); } }
  async function stowIn(p) {
    const v = await A.dlg('Stow in…', null, [['⚓ Cargo Hold', '__hold'], ...cabs.map(c => ['🧰 ' + c, c]), ['➕ New cabin', '__new', ''], ['Cancel', null, 'ghost']]);
    if (v === null || v === undefined) return;
    if (v === '__new') { const n = await A.askText('Name the new cabin', ''); if (!n) return; if (!cabs.includes(n)) { cabs.push(n); await setM('cabs', cabs); } p.cab = n; }
    else p.cab = v === '__hold' ? null : v;
    await put('pics', p); repaint();
  }
  async function rename(p) { const n = await A.askText('Name this picture', p.title); if (n) { p.title = n.slice(0, 40); await put('pics', p); repaint(); } }
  async function fav(p) { p.fav = p.fav ? 0 : 1; await put('pics', p); repaint(); }
  async function overboard(p) {
    if (!await A.ask('Throw "' + p.title + '" overboard? This cannot be undone.', 'Throw overboard')) return;
    await del('pics', p.id); P = P.filter(x => x.id !== p.id); A.toast('Thrown overboard'); goV('grid');
  }
  async function exportAll() {
    if (!P.length) return A.say('There are no pictures to export yet.');
    A.toast('Packing your pictures…', 3000);
    try {
      const files = [], lines = ['Captain\u2019s Gallery export ' + new Date().toLocaleString(), ''];
      let n = 0;
      for (const p of [...P].reverse()) {
        n++; const fn = String(n).padStart(3, '0') + '-' + (p.title.replace(/[^\w\- ]+/g, '').trim().slice(0, 30) || 'picture') + '.jpg';
        files.push({ n: fn, d: new Uint8Array(await p.blob.arrayBuffer()) });
        lines.push(fn + ' | ' + badge(p) + ' | ' + (p.who || 'maker not written') + ' | ' + RULES[p.src]);
      }
      files.push({ n: 'sources.txt', d: new TextEncoder().encode(lines.join('\n')) });
      const blob = new Blob(zip(files), { type: 'application/zip' }), name = 'captains-gallery-' + new Date().toISOString().slice(0, 10) + '.zip', f = new File([blob], name, { type: 'application/zip' });
      let ok = false;
      if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Captain\u2019s Gallery' }); ok = true; } catch (e) { if (e && e.name === 'AbortError') return; } }
      if (!ok) { const u = URL.createObjectURL(blob), a = A.h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
      if (await A.ask('Is the file safe in Google Drive or Files? If yes, throw these pictures overboard to make room.', 'Throw all overboard')) {
        for (const p of P) await del('pics', p.id); P = [];
      }
      repaint();
    } catch (e) { A.say('Export problem: ' + e.message); }
  }

  /* ---- views ---- */
  function chipBtn(k, v, l) { return A.h('button', { class: 'chip' + (st.a[k] === v ? ' on' : ''), style: 'margin:4px 4px 4px 0', onclick: () => { st.a[k] = v; if (k === 'from') { st.a.blob = null; st.a.src = null; } repaint(); } }, l); }
  function fileIn(cap) { const i = A.h('input', { type: 'file', accept: 'image/*', style: 'display:none', onchange: () => pickFile(i.files[0]) }); if (cap) i.setAttribute('capture', 'environment'); return i; }

  function grid() {
    const n = P.length, near = n >= WARN, hold = P.filter(p => !p.cab).length;
    const list = P.filter(p => st.f === 'all' || (st.f === 'hold' ? !p.cab : p.cab === st.f));
    const cover = A.h('div', { class: 'stage' }); cover.innerHTML = COVER;
    const chip = (id, l) => A.h('button', { class: 'chip' + (st.f === id ? ' on' : ''), onclick: () => { st.f = id; repaint(); } }, l);
    return A.h('div', { class: 'wrap' }, A.back(), A.h('h1', {}, 'Captain\u2019s Gallery'),
      A.h('p', { class: 'sub' }, 'Your private pictures. Nobody else can see them.'), cover,
      A.h('div', { style: 'margin:8px 0' }, A.h('div', { style: 'font-size:14px;opacity:.85' }, '🖼️ ' + n + ' of ' + MAX + ' pictures'),
        A.h('div', { style: 'height:10px;border-radius:5px;background:#173A5C;border:1px solid #C9A24B;overflow:hidden;margin-top:4px' },
          A.h('div', { style: 'height:100%;width:' + Math.min(100, n / MAX * 100) + '%;background:' + (n >= MAX ? '#B5412F' : near ? '#F5A623' : '#2F6F73') }))),
      n >= MAX ? A.h('div', { class: 'banner', style: 'border-color:#B5412F' }, '🚫 The gallery is full. Export your pictures to Google Drive, then throw some overboard to make room.')
        : near ? A.h('div', { class: 'banner' }, '⚠️ The gallery is nearly full (' + n + ' of ' + MAX + '). Time to export your pictures to Google Drive.') : null,
      A.big('📸', 'Stow a picture', n >= MAX ? 'Gallery full: export first' : 'From Photos, camera or the Drawing Table', () => n >= MAX ? full() : goV('add')),
      A.h('div', { class: 'chips' }, chip('all', 'All'), chip('hold', '⚓ Cargo Hold (' + hold + ')'), cabs.map(c => chip(c, c))),
      list.length ? A.h('div', { class: 'grid' }, list.map((p, i) => A.h('button', { class: 'card', style: 'border:0;text-align:left;font:inherit;--r:' + (i % 2 ? 1 : -1) + 'deg', onclick: () => goV('photo', p.id) },
        A.h('span', { class: 'pin' }), A.h('img', { src: url(p), alt: p.title }), A.h('p', { style: 'margin:6px 0 2px;font-weight:700' }, (p.fav ? '⭐ ' : '') + p.title),
        A.h('small', {}, badge(p) + ' · ' + (p.cab || 'Cargo Hold')))))
        : A.h('p', { class: 'note' }, n ? 'No pictures here yet.' : 'Your gallery is empty. Stow your first picture!'),
      A.h('h2', { style: 'margin-top:18px' }, 'Gallery Cabins'),
      A.h('div', { class: 'shelves' }, cabs.slice(0, 6).map(c => A.h('button', { class: 'shelf', onclick: () => { st.f = c; repaint(); window.scrollTo(0, 0); } }, A.h('b', {}, P.filter(p => p.cab === c).length), A.h('span', {}, c)))),
      A.h('button', { class: 'act ghost', onclick: exportAll }, '📤 Export to Google Drive'),
      A.h('p', { class: 'note' }, 'Pictures are kept on this iPad only. Lifeboat codes do not include them, so use Export to keep them safe.'));
  }

  function addView() {
    const a = st.a, need = a.src === 'online' || a.src === 'game', ds = A.drawings().slice(0, 12);
    const cam = fileIn(false), pho = fileIn(false);
    const back = A.h('button', { class: 'back', onclick: () => goV('grid') }, '\u2B05 Captain\u2019s Gallery');
    const step1 = A.h('div', { class: 'page' }, A.h('h3', {}, '1. Where did it come from?'), cam, pho,
      A.h('button', { class: 'chip' + (a.from === 'photos' ? ' on' : ''), style: 'margin:4px 4px 4px 0', onclick: () => { a.from = 'photos'; a.blob = null; pho.click(); } }, '📸 iPad Photos'),
      A.h('button', { class: 'chip' + (a.from === 'cam' ? ' on' : ''), style: 'margin:4px 4px 4px 0', onclick: () => { a.from = 'cam'; a.blob = null; cam.click(); } }, '📷 Camera or Photos'),
      A.h('button', { class: 'chip' + (a.from === 'draw' ? ' on' : ''), style: 'margin:4px 4px 4px 0', onclick: () => { a.from = 'draw'; a.blob = null; a.src = 'mine'; repaint(); } }, '📐 My drawing'));
    if (a.from === 'draw' && !a.blob) step1.append(ds.length ? ds.map((d, i) => A.h('button', { class: 'opt', onclick: () => pickDrawing(d) }, '📐 ' + (d.title || 'Drawing ' + (ds.length - i)))) : A.h('p', { class: 'hint' }, 'No drawings yet. Make one at the Drawing Table first.'));
    const cabBlock = () => A.h('div', { class: 'page' }, A.h('h3', {}, (need ? '4' : a.from === 'draw' ? '2' : '3') + '. Which cabin?'),
      A.h('p', { class: 'hint' }, 'Pick where it lives. You can change it later.'),
      A.h('button', { class: 'chip' + (!a.cab ? ' on' : ''), style: 'margin:4px 4px 4px 0', onclick: () => { a.cab = null; repaint(); } }, '⚓ Cargo Hold'),
      cabs.map(c => A.h('button', { class: 'chip' + (a.cab === c ? ' on' : ''), style: 'margin:4px 4px 4px 0', onclick: () => { a.cab = c; repaint(); } }, '🧰 ' + c)),
      A.h('button', { class: 'chip', style: 'margin:4px 4px 4px 0', onclick: async () => { const n = await A.askText('Name the new cabin', ''); if (!n) return; const nm = n.slice(0, 24); if (!cabs.includes(nm)) { cabs.push(nm); await setM('cabs', cabs); } a.cab = nm; repaint(); } }, '➕ New cabin'));
    const out = [back, A.h('h2', {}, 'Stow a picture'), A.h('p', { class: 'sub' }, 'Writing is only needed for pictures from online.'), step1];
    if (a.blob) {
      const u = URL.createObjectURL(a.blob);
      out.push(A.h('div', { class: 'stage' }, A.h('img', { src: u, style: 'display:block;width:100%;max-height:300px;object-fit:contain;background:#000', onload: () => setTimeout(() => URL.revokeObjectURL(u), 1000) })));
      if (a.from !== 'draw') out.push(A.h('div', { class: 'page' }, A.h('h3', {}, '2. Who made it?'), chipBtn('src', 'mine', '✅ I did'), chipBtn('src', 'online', '🧭 Found online'), chipBtn('src', 'game', '🎮 Game screenshot'), chipBtn('src', 'unk', '❓ Not sure')));
      if (a.src) {
        const ok = !need || (a.url || '').trim();
        if (need) { const inp = A.h('input', { class: 'dline', placeholder: 'website name or who made it', value: a.url || '' }); const sv = A.h('button', { class: 'act', onclick: save }, '⚓ Stow it'); sv.disabled = !ok; inp.addEventListener('input', () => { a.url = inp.value; sv.disabled = !inp.value.trim(); }); out.push(A.h('div', { class: 'page' }, A.h('h3', {}, '3. Where did you find it?'), A.h('p', { class: 'hint' }, 'Write the website or who made it. This keeps you safe from copyright problems.'), inp), cabBlock(), sv); }
        else { out.push(A.h('div', { class: 'banner' }, a.src === 'unk' ? '❓ No problem. It is stowed as private, maker unknown.' : '✅ Yours! No source needed.')); out.push(cabBlock(), A.h('button', { class: 'act', onclick: save }, '⚓ Stow it')); }
      }
    }
    return A.h('div', { class: 'wrap' }, out);
  }

  function photoView() {
    const p = cur(); if (!p) return grid();
    const row = (k, v) => A.h('div', { style: 'display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:2px solid #c5d3e2' }, A.h('b', { style: 'opacity:.65' }, k), A.h('span', {}, v));
    return A.h('div', { class: 'wrap' }, A.h('button', { class: 'back', onclick: () => goV('grid') }, '\u2B05 Captain\u2019s Gallery'), A.h('h2', {}, p.title),
      A.h('div', { class: 'stage' }, A.h('img', { src: url(p), alt: p.title, style: 'display:block;width:100%;background:#000' })),
      A.h('div', { class: 'page' }, row('Badge', badge(p)), row('Cabin', p.cab || '⚓ Cargo Hold'), row('Who made it?', p.who || 'Not written yet'), row('Ship\u2019s rules', RULES[p.src]), row('Stowed', new Date(p.at).toLocaleDateString('en-GB'))),
      p.src === 'mine' ? A.h('div', { class: 'banner' }, '✅ You made this one, so it is yours.') : A.h('div', { class: 'banner' }, '🧭 This picture belongs to someone else, so it stays private.'),
      A.h('button', { class: 'act', onclick: () => stowIn(p) }, '⚓ Stow in…'),
      A.h('button', { class: 'act ghost', onclick: () => fav(p) }, p.fav ? '⭐ Captain\u2019s favourite' : '☆ Make it a favourite'),
      A.h('button', { class: 'act ghost', onclick: () => rename(p) }, '✏️ Rename'),
      A.h('button', { class: 'act ghost', onclick: () => A.say('Coming soon: you will be able to ask the Harbour Master (a parent) to approve sharing. For now, pictures stay private.') }, '🚩 Ask to share'),
      A.h('button', { class: 'act red', onclick: () => overboard(p) }, 'Throw overboard'));
  }

  function view() { return st.v === 'add' ? addView() : st.v === 'photo' ? photoView() : grid(); }

  /* ---- autosave from the Drawing Table: one picture per drawing, updated in place, no coal (the drawing itself already earns) ---- */
  let chain = Promise.resolve(), warnedFull = false;
  const hasArt = sc => Array.isArray(sc) && sc.some(o => o.k !== 'bg');
  function autosave(api, key, scene) {
    chain = chain.then(async () => {
      if (!key || !hasArt(scene)) return;
      A = A || api;
      if (!loaded) await load();
      const blob = await fromDrawing({ scene });
      let p = P.find(x => x.drawId === key);
      if (p) { if (urls[p.id]) { try { URL.revokeObjectURL(urls[p.id]); } catch (e) {} delete urls[p.id]; } p.blob = blob; await put('pics', p); return; }
      if (P.length >= MAX) { if (!warnedFull) { warnedFull = true; A.toast('Gallery is full, so this drawing was not auto-saved. Export some pictures first.', 3500); } return; }
      if (!cabs.includes('My creations')) { cabs.push('My creations'); await setM('cabs', cabs); }
      p = { id: A.uid(), drawId: key, title: 'Drawing ' + new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), blob, src: 'mine', who: '', kind: 'draw', cab: 'My creations', fav: 0, at: Date.now() };
      await put('pics', p); P.unshift(p); repaint();
    }).catch(() => { warn('Your drawing was NOT copied to the gallery. The iPad may be full. Press Stow it and ask a grown-up to free up space.'); });
    return chain;
  }
  function discard(key) {
    chain = chain.then(async () => {
      if (!key) return; if (!loaded) await load();
      const p = P.find(x => x.drawId === key); if (!p) return;
      await del('pics', p.id); P = P.filter(x => x !== p);
    }).catch(() => {});
    return chain;
  }

  window.Gallery = {
    MAX, WARN, autosave, discard,
    page(api) {
      A = api; st.v = 'grid'; box = A.h('div', {});
      if (!loaded) { box.append(A.h('div', { class: 'wrap' }, A.h('p', { class: 'sub' }, 'Opening the gallery…'))); load().then(repaint).catch(e => box.replaceChildren(A.h('p', { class: 'banner' }, 'The gallery could not open: ' + e.message))); }
      else A.fill(box, view());
      return box;
    },
    _t: { zip, crc, get P() { return P; }, save, st, load, MAX }
  };
})();
