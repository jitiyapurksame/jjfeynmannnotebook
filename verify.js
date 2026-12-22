// Smoke tests for J.J.'s Ship Log v2 (index.html). Run: npm install && npm run verify
// Uses jsdom + fake-indexeddb. It does NOT test touch/pen input on a real device.
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const fi = require('fake-indexeddb');
const gjs = fs.readFileSync(path.join(__dirname, 'gallery.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('<script src="gallery.js"></script>', () => '<script>' + gjs + '</script>');
const wait = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) failed++; };

function boot() {
  // alert/confirm/prompt are deleted on purpose: the app must never use them.
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://x.test/',
    beforeParse(w) { w.indexedDB = new fi.IDBFactory(); w.scrollTo = () => {}; w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.Blob = w.Blob || Blob;
      w.Image = class { set src(v) { setTimeout(() => this.onload && this.onload(), 0); } };
      w.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {}, fillRect() {} });
      w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(new w.Blob(['x'], { type: 'image/png' })); };
      w.URL.createObjectURL = () => 'blob:test'; w.URL.revokeObjectURL = () => {}; delete w.alert; delete w.confirm; delete w.prompt;
      w.addEventListener('error', e => { console.log('FAIL page error: ' + e.message); failed++; }); } });
  const d = dom.window.document;
  return {
    dom, d,
    click(t, nth = 0) { const b = [...d.querySelectorAll('button')].filter(x => x.textContent.includes(t) || x.getAttribute('aria-label') === t)[nth]; if (!b) throw new Error('no button: ' + t); b.click(); },
    fire(el, v) { el.value = v; el.dispatchEvent(new dom.window.Event('input')); },
    async dialog(v, label) { const sh = [...d.querySelectorAll('.sheet')].pop(); const i = sh.querySelector('input'); if (i && v != null) i.value = v;
      (label ? [...sh.querySelectorAll('.opt')].find(b => b.textContent.includes(label)) : sh.querySelector('.opt')).click(); await wait(150); },
    hud() { return (d.querySelector('.hud') || {}).textContent || ''; },
    text() { return d.getElementById('app').textContent.replace(/\s+/g, ' '); },
  };
}

(async () => {
  const a = boot(); await wait(600);
  ok(a.hud().includes('Cabin boy'), 'home loads with rank HUD');

  // Quick note: pin, score, rename, edit, delete
  a.click('Quick Notes'); await wait(30); a.fire(a.d.querySelector('textarea'), 'idea');
  a.click('Paper colour 3'); a.click('Pin colour 2');
  ok(a.d.querySelector('.card.prev').className.includes('c2'), 'note colour preview updates');
  a.click('Pin it'); await wait(150);
  const N = () => a.d.querySelector('.card:not(.prev)');
  ok(N().querySelector('p').textContent === 'idea', 'note pinned');
  ok(N().className.includes('c2') && N().getAttribute('style').toLowerCase().includes('#2e86de'), 'note keeps chosen paper and pin colour');
  a.click('Promenade'); await wait(30); ok(a.hud().includes('2 mi'), 'note earns 2 miles');
  a.click('Quick Notes'); await wait(30); N().click(); await wait(30);
  a.fire(a.d.querySelector('textarea'), 'edited'); a.click('Paper colour 6'); a.click('Pin colour 8'); a.click('Save changes'); await wait(120);
  ok(a.d.querySelector('.card p').textContent === 'edited', 'note edited');
  ok(a.d.querySelector('.card').className.includes('c5') && a.d.querySelector('.card').getAttribute('style').toLowerCase().includes('#ffffff'), 'note and pin colours can be changed when editing');
  a.d.querySelector('.card').click(); await wait(20); a.click('Rename'); await wait(20); await a.dialog('Shopping');
  ok(a.d.querySelector('.card b') && a.d.querySelector('.card b').textContent === 'Shopping', 'note renamed');
  a.click('Stow 1'); await wait(20); a.click('New cabin'); await wait(20); await a.dialog('Ideas');
  ok([...a.d.querySelectorAll('.chip')].some(c => c.textContent === 'Ideas'), 'new cabin created and note stowed');

  // Captain's Log: full page scoring
  a.click('Promenade'); await wait(30); a.click("Captain's Log"); await wait(30);
  [...a.d.querySelectorAll('textarea.ruled')].forEach(b => a.fire(b, 'x')); a.click('Close the log'); await wait(150);
  a.click('Promenade'); await wait(30);
  ok(a.hud().includes('137 mi') && a.hud().includes('3'), 'full log earns 135 miles (+2 note) and 3 stars');

  // Shop: buy Sailor suit (20 coal)
  a.click("Purser's Shop"); await wait(30);
  const sailor = [...a.d.querySelectorAll('.prod')].find(p => p.textContent.includes('Sailor suit')); sailor.querySelector('button').click(); await wait(100);
  ok(a.d.querySelector('.wrap p').textContent.includes('39 coal'), 'shop purchase deducts coal (59 -> 39)');

  // Drawing table: captain, paper, stow
  a.click('Promenade'); await wait(30); a.click('Drawing Table'); await wait(30);
  a.click('Blocky Captain'); await wait(20); ok(a.d.querySelectorAll('.stage [data-id]').length === 7, 'Blocky Captain adds 7 parts');
  a.click('Blocky Captainess'); await wait(20); ok(a.d.querySelectorAll('.stage [data-id]').length === 16, 'Captainess adds 9 parts');
  a.click('Items'); await wait(15);
  for (const t of ['Shapes', 'Nautical', 'Vehicles', 'Animals', 'Space', 'RPG', 'Engineer', 'Science', 'Food']) { a.click(t); await wait(15); a.d.querySelector('.tgrid .tray').click(); }
  ok(a.d.querySelectorAll('.stage [data-id]').length === 25, 'every item tab adds a piece');
  const tfm = () => [...a.d.querySelectorAll('.stage [data-id]')].map(g => g.getAttribute('transform'));
  a.click('Face right'); await wait(10);
  ok(tfm().some(t => t.includes('rotate(90)')), 'Face right turns the selected piece 90 degrees');
  ok(a.d.querySelector('[aria-label="Face right"]').className.includes('on'), 'active direction is highlighted');
  a.click('Face down-left'); await wait(10); ok(tfm().some(t => t.includes('rotate(225)')), 'diagonal direction works (225)');
  a.click('Face up'); await wait(10); ok(tfm().some(t => t.includes('rotate(0)') && t.includes('scale(1.2 1.2)')), 'Face up returns to upright');
  a.click('Flip left-right'); await wait(10); ok(tfm().some(t => t.includes('scale(-1.2 1.2)')), 'Flip left-right mirrors the piece');
  a.click('Flip up-down'); await wait(10); ok(tfm().some(t => t.includes('scale(-1.2 -1.2)')), 'Flip up-down mirrors vertically');
  a.click('Flip left-right'); a.click('Flip up-down'); await wait(10); ok(!tfm().some(t => t.includes('-1.2')), 'flipping twice restores the piece');
  a.click('Undo'); await wait(10); ok(tfm().some(t => t.includes('scale(1.2 -1.2)')), 'flips can be undone');
  a.click('Save picture'); await wait(100);
  ok([...a.d.querySelectorAll('.sheet')].some(x => x.textContent.includes('Picture ready') && x.textContent.includes('press and hold')), 'Save picture shows the save-to-Photos instructions');
  ok([...a.d.querySelectorAll('.sheet img')].length === 1, 'Save picture sheet previews the picture');
  a.click('Close'); await wait(10); ok(a.d.querySelectorAll('.sheet').length === 0, 'picture sheet closes');
  a.click('Stow it'); await wait(150); a.click('Promenade'); await wait(30);
  ok(a.hud().includes('145 mi') && a.hud().includes('49 coal'), 'new drawing earns 8 miles and 10 coal');

  // Lifeboat round trip into a second, empty instance
  a.click('Lifeboat'); await wait(30); a.click('Make Lifeboat code'); await wait(500);
  const code = [...a.d.querySelectorAll('textarea.code')].slice(0, -1).map(t => t.value).join('\n');
  ok(code.startsWith('LIFEBOAT|'), 'Lifeboat code generated');
  const b = boot(); await wait(600);
  b.click('Lifeboat'); await wait(30); b.fire([...b.d.querySelectorAll('textarea.code')].pop(), code); b.click('Restore from code'); await wait(400);
  b.click('Promenade'); await wait(30);
  ok(b.hud().includes('145 mi') && b.hud().includes('49 coal'), 'restore brings back miles, coal and spending');
  b.click("Purser's Shop"); await wait(30); ok(b.d.querySelectorAll('.own').length === 1, 'restore keeps purchased items');
  b.click('Promenade'); await wait(30); b.click('Chart Room'); await wait(30); ok(b.d.querySelectorAll('.card img').length === 1, 'restored drawing shows');

  // Delete + shelf rename/delete
  a.click('Promenade'); await wait(30); a.click('Chart Room'); await wait(30); a.d.querySelector('.card').click(); await wait(20); a.click('Open / edit'); await wait(40);
  a.click('Delete'); await wait(20); await a.dialog(null, 'Throw overboard'); ok(a.text().includes('Nothing here yet'), 'drawing deleted');
  a.click('Promenade'); await wait(30); a.click('Note Cabins'); await wait(30);
  [...a.d.querySelectorAll('.chip')].find(c => c.textContent === 'Ideas').click(); await wait(20);
  a.click('Rename cabin'); await wait(20); await a.dialog('Big ideas'); ok([...a.d.querySelectorAll('.chip')].some(c => c.textContent === 'Big ideas'), 'shelf renamed');
  a.click('Delete cabin'); await wait(20); await a.dialog(null, 'Delete cabin');
  ok(![...a.d.querySelectorAll('.chip')].some(c => c.textContent === 'Big ideas'), 'shelf deleted (items return to Cargo Hold)');

  // Oct 2026 (2): ship name, home order, copy / save text
  a.click('Promenade'); await wait(30);
  const kids = [...a.d.querySelector('.wrap').children];
  const iBig = kids.findIndex(e => e.classList.contains('tiles')), iHud = kids.findIndex(e => e.classList.contains('hud')), iSh = kids.findIndex(e => e.classList.contains('shelves'));
  ok(iBig > -1 && iBig < iHud && iHud < iSh, 'home: big buttons first, rank then shelves at the bottom');
  ok(a.d.querySelector('svg.banner-art') && !a.d.querySelector('.cap') && a.d.querySelector('.shipemo').textContent === '🚢', 'home shows liner art and one default ship emoji');
  ok(a.d.getElementById('shipname').textContent === "J.J.'s Ship Log", 'default ship name');
  a.click('Rename ship'); await wait(20); await a.dialog('S.S. Wombat');
  ok(a.d.getElementById('shipname').textContent === 'S.S. Wombat' && a.d.title === 'S.S. Wombat', 'ship can be renamed');
  a.click('Rename ship'); await wait(20); await a.dialog('');
  ok(a.d.getElementById('shipname').textContent === "J.J.'s Ship Log", 'empty name falls back to default');
  a.click('Rename ship'); await wait(20); a.click('Emoji 🐙'); await wait(10); await a.dialog('S.S. Wombat');
  ok(a.d.querySelector('.shipemo').textContent === '🐙' && a.d.getElementById('shipname').textContent === 'S.S. Wombat', 'ship emoji can be changed with the name');
  a.click('Rename ship'); await wait(20); ok([...a.d.querySelectorAll('.emo.on')].map(b => b.textContent).join() === '🐙', 'dialog highlights current emoji'); await a.dialog(null, 'Cancel');
  ok(a.d.querySelector('.shipemo').textContent === '🐙', 'cancel keeps emoji');
  let copied = null; Object.defineProperty(a.dom.window.navigator, 'clipboard', { value: { writeText: async t => { copied = t; } }, configurable: true });
  a.click('Quick Notes'); await wait(30); a.fire(a.d.querySelector('textarea'), 'hello team');
  a.click('Copy'); await wait(30); ok(copied === 'hello team', 'Quick Note text copied to clipboard');
  a.click('Save .txt'); await wait(20); ok(/Saved as a text file/.test(a.d.body.textContent), 'Save .txt works');
  a.click('Pin it'); await wait(120); a.d.querySelector('.card:not(.prev)').click(); await wait(30);
  a.fire(a.d.querySelector('input.dline'), 'Greeting'); copied = null; a.click('Copy'); await wait(30);
  ok(copied && copied.startsWith('Greeting') && copied.includes('hello team'), 'Edit note: copy includes title and text');
  const bk = await (async () => { a.click('Notice Board'); await wait(20); return null; })();

  // Oct 2026 (3): mushroom figures, items search, scenes locked / unlocked
  const cnt = () => a.d.querySelectorAll('.stage svg [data-id]').length;
  a.click('Promenade'); await wait(30); a.click('Drawing Table'); await wait(40);
  a.click('Characters'); await wait(10); const c0 = cnt();
  a.click('Mushroom Boy'); await wait(20);
  ok(cnt() === c0 + 7 && a.d.querySelector('.stage svg').innerHTML.includes('F6E7B4'), 'Mushroom Boy adds a figure with a mushroom hat');
  a.click('Mushroom Girl'); await wait(20); ok(cnt() === c0 + 16, 'Mushroom Girl adds a figure with hair and hat');
  a.click('Items'); await wait(10);
  ok(!!a.d.querySelector('input.srch') && a.d.querySelectorAll('.kws .chip').length > 12, 'Items section has a search box, suggestions and categories');
  a.click('All'); await wait(10);
  ok(a.d.querySelector('.tgrid') && a.d.querySelectorAll('.tgrid .tray').length > 60, 'Items grid lists all pre-made items in a scroll area');
  const search = async t => { a.fire(a.d.querySelector('input.srch'), t); await wait(10); };
  await search('eiffel'); ok(a.d.querySelectorAll('.tgrid .tray').length === 1, 'search finds one item');
  let n0 = cnt(); a.click('Eiffel Tower (France)'); await wait(10); ok(cnt() === n0 + 1, 'searched item can be added');
  await search('tree'); ok(a.d.querySelectorAll('.tgrid .tray').length >= 3, 'search tree finds emoji trees');
  n0 = cnt(); a.click('tree plant'); await wait(10); ok(cnt() === n0 + 1 && a.d.querySelector('.stage svg').innerHTML.includes('🌳'), 'emoji piece renders as text');
  await search('france'); ok(a.d.querySelectorAll('.tgrid .tray').length === 1, 'search by country works');
  await search('zzzz'); ok(/Nothing found/.test(a.d.querySelector('.tgrid').textContent), 'empty search shows a friendly message');
  a.click('mushroom'); await wait(10); ok(a.d.querySelector('input.srch').value === 'mushroom' && a.d.querySelectorAll('.tgrid .tray').length >= 3, 'tapping a suggestion searches');
  a.click('Platformer'); await wait(10); ok(a.d.querySelector('input.srch').value === '' && a.d.querySelectorAll('.tgrid .tray').length === 12, 'category chip shows its items');
  // scenes: locked until enough notes / drawings are made (fresh app, empty storage)
  const f = boot(); await wait(600);
  const chipTxt = n => [...f.d.querySelectorAll('.chip')].map(c => c.textContent).find(t => t.includes(n));
  const toTable = async () => { try { f.click('Promenade'); } catch (e) {} await wait(30); f.click('Drawing Table'); await wait(40); f.click('Scenes'); await wait(10); };
  const pin = async i => { try { f.click('Promenade'); } catch (e) {} await wait(30); f.click('Quick Notes'); await wait(30); f.fire(f.d.querySelector('textarea'), 'note ' + i); f.click('Pin it'); await wait(120); };
  f.click('Drawing Table'); await wait(40); f.click('Scenes'); await wait(10);
  ok(/🔒 Garden · 0\/3/.test(chipTxt('Garden')) && /🔒 City · 0\/6/.test(chipTxt('City')) && /🔒 Countryside · 0\/10/.test(chipTxt('Countryside')), 'new scenes start locked with progress');
  f.click('Garden'); await wait(10);
  ok(!f.d.querySelector('.stage svg').innerHTML.includes('#3E8E41') && /make 3 more notes or drawings/.test(f.d.body.textContent), 'locked scene cannot be used and explains how to unlock');
  for (let i = 0; i < 3; i++) await pin(i);
  ok(/New scene unlocked: Garden/.test(f.d.body.textContent), 'third note unlocks the Garden');
  await toTable();
  ok(!/🔒/.test(chipTxt('Garden')) && /🔒 City · 3\/6/.test(chipTxt('City')), 'Garden open, City still locked at 3/6');
  f.click('Garden'); await wait(10); ok(f.d.querySelector('.stage svg').innerHTML.includes('#6CBF4B'), 'Garden scene paper applies when unlocked');
  for (let i = 3; i < 10; i++) await pin(i);
  await toTable(); ok(!/🔒/.test(chipTxt('City')) && !/🔒/.test(chipTxt('Countryside')), 'all three scenes open after 10 notes / drawings');
  f.click('City'); await wait(10); ok(f.d.querySelector('.stage svg').innerHTML.includes('#4A5560'), 'City scene paper applies');
  f.click('Countryside'); await wait(10); ok(f.d.querySelector('.stage svg').innerHTML.includes('#C0392B'), 'Countryside scene paper applies');

  // Nov 2026: Start again button + birds & cars build kits
  const z = boot(); await wait(600);
  const zc = () => z.d.querySelectorAll('.stage svg [data-id]').length;
  const zTable = async () => { try { z.click('Promenade'); } catch (e) {} await wait(30); z.click('Drawing Table'); await wait(40); };
  await zTable(); z.click('Start again'); await wait(20);
  ok(z.d.querySelectorAll('.sheet').length === 0, 'Start again on an empty table does not ask anything');
  z.click('Blocky Captain'); await wait(20); ok(zc() === 7, 'figure added before Start again');
  z.click('Start again'); await wait(20);
  const dsh = () => [...z.d.querySelectorAll('.sheet')].pop();
  ok(dsh() && /keep this draft in your Sketchbook/.test(dsh().textContent) && /Yes, stow it first/.test(dsh().textContent) && /No, wipe it away/.test(dsh().textContent), 'Start again asks whether to keep the draft in the Sketchbook');
  await z.dialog(null, 'Cancel'); ok(zc() === 7, 'Cancel keeps the drawing untouched');
  z.click('Start again'); await wait(20); await z.dialog(null, 'No, wipe'); await wait(60);
  ok(zc() === 0, 'No, wipe it away clears the table');
  z.click('Promenade'); await wait(30); z.click('Chart Room'); await wait(30); ok(z.d.querySelectorAll('.card').length === 0, 'wiping does not add a sketch');
  await zTable(); z.click('Blocky Captain'); await wait(20); z.click('Start again'); await wait(20); await z.dialog(null, 'Yes, stow'); await wait(200);
  ok(zc() === 0, 'Yes, stow it first starts a fresh page afterwards');
  z.click('Promenade'); await wait(30); ok(z.hud().includes('8 mi') && z.hud().includes('10 coal'), 'draft stowed from Start again earns the usual drawing reward');
  z.click('Chart Room'); await wait(30); ok(z.d.querySelectorAll('.card img').length === 1, 'draft was saved in the Sketchbook');
  await zTable(); z.click('Birds & Cars'); await wait(10);
  ok(z.d.querySelectorAll('.kits .kit').length === 6, 'Birds & Cars section shows 6 kits');
  ok(z.d.querySelector('[aria-label="Dove (locked)"]') && z.d.querySelector('[aria-label="Parrot (locked)"]') && z.d.querySelector('[aria-label="Camper van (locked)"]') && z.d.querySelector('[aria-label="Race beetle (locked)"]'), 'Dove, Parrot, Camper van and Race beetle start locked');
  ok(!z.d.querySelector('[aria-label="Pigeon (locked)"]') && !z.d.querySelector('[aria-label="Beetle car (locked)"]'), 'Pigeon and Beetle car are free');
  z.click('Pigeon'); await wait(20); ok(zc() === 9, 'Pigeon kit adds 9 grouped parts');
  const gs = new Set(); z.d.querySelectorAll('.stage svg [data-id]').forEach(e => gs.add(e.getAttribute('data-id'))); ok(gs.size === 9, 'pigeon parts are separate pieces');
  z.click('Beetle car'); await wait(20); ok(zc() === 16, 'Beetle car kit adds 7 parts');
  z.click('Dove (locked)'); await wait(20); ok(zc() === 16 && /stow 1 more drawing to unlock/.test(z.d.body.textContent), 'locked Dove explains how to unlock (1 drawing already stowed)');
  ok(z.d.querySelectorAll('.tgrid .tray').length === 14 && z.d.querySelectorAll('.tgrid .tray.lk').length === 6, 'bird parts: 14 shown, 6 locked');
  z.click('Olive branch (locked)'); await wait(10); ok(zc() === 16, 'locked part cannot be added');
  z.click('Wing'); await wait(10); ok(zc() === 17, 'free bird part can be added');
  z.click('Car parts'); await wait(10); ok(z.d.querySelectorAll('.tgrid .tray').length === 12, 'car parts: 12 shown');
  z.click('Wheel'); await wait(10); ok(zc() === 18, 'free car part can be added');
  z.click('Stow it'); await wait(200); ok(/New bird & car pieces unlocked: Dove, Olive branch/.test(z.d.body.textContent), 'second stowed drawing unlocks Dove and the olive branch');
  await zTable(); z.click('Birds & Cars'); await wait(10);
  ok(!z.d.querySelector('[aria-label="Dove (locked)"]') && !!z.d.querySelector('[aria-label="Parrot (locked)"]'), 'Dove open, Parrot still locked');
  z.click('Dove'); await wait(20); ok(zc() === 9 && z.d.querySelector('.stage svg').innerHTML.includes('#4DAA57'), 'Dove kit adds 8 parts plus the olive branch');
  z.click('Start again'); await wait(20); await z.dialog(null, 'No, wipe'); await wait(60); z.click('Birds & Cars'); await wait(10);
  ok(!z.d.querySelector('[aria-label="Dove (locked)"]'), 'unlocked kits stay unlocked after a fresh page');
  for (let i = 3; i <= 6; i++) { z.click('Pigeon'); await wait(10); z.click('Stow it'); await wait(150); await zTable(); z.click('Birds & Cars'); await wait(10); }
  ok(!z.d.body.querySelector('.kits .kit.lk'), 'six stowed drawings unlock every kit');
  for (const nm of ['Parrot', 'Camper van', 'Race beetle']) { const n0 = zc(); z.click(nm); await wait(10); ok(zc() > n0, nm + ' kit adds parts'); }
  z.click('Car parts'); await wait(10); ok(z.d.querySelectorAll('.tgrid .tray.lk').length === 0, 'all car parts unlocked');
  const dom0 = new Set(); z.d.querySelectorAll('.stage svg [data-id]').forEach(e => dom0.add(e.getAttribute('data-id'))); ok(!/undefined|NaN/.test(z.d.querySelector('.stage svg').innerHTML), 'kits render without NaN or undefined');

  // ---- Captain's Gallery ----
  const g = boot(); await wait(600); const G = g.dom.window.Gallery;
  g.dom.window.Blob.prototype.arrayBuffer = g.dom.window.Blob.prototype.arrayBuffer || function () { return Promise.resolve(new ArrayBuffer(1)); };
  ok(g.text().includes("Captain's Gallery"), 'home has the Captain\'s Gallery button');
  const h0 = g.hud(); g.click("Captain's Gallery"); await wait(150);
  ok(g.text().includes('0 of ' + G.MAX + ' pictures') && g.text().includes('Your gallery is empty'), 'gallery opens empty with a picture counter');
  const addPic = async (kind, src, who) => {
    g.click('Stow a picture'); await wait(20);
    if (kind === 'draw') { g.click('My drawing'); await wait(20); return false; }
    g.click('iPad Photos'); const inp = g.d.querySelectorAll('input[type=file]')[1];
    Object.defineProperty(inp, 'files', { value: [new g.dom.window.File(['x'], 'p.jpg', { type: 'image/jpeg' })], configurable: true });
    inp.dispatchEvent(new g.dom.window.Event('change')); await wait(250);
    g.click(src); await wait(20);
    if (who != null) { const si = g.d.querySelector('.dline'); const sv = [...g.d.querySelectorAll('button')].find(b => b.textContent.includes('Stow it')); ok(sv.disabled, 'Stow it is locked until the source is written'); g.fire(si, who); ok(!sv.disabled, 'writing the source unlocks Stow it'); }
    g.click('Stow it'); await wait(250); return true;
  };
  await addPic('photo', 'I did');
  ok(g.text().includes('1 of ') && g.text().includes('I took it') && g.text().includes('Cargo Hold'), 'own picture is stowed in the Cargo Hold');
  g.d.querySelector('.back').click(); await wait(30); ok(g.hud() !== h0, 'own picture earns miles and coal'); g.click("Captain's Gallery"); await wait(100);
  await addPic('photo', 'Found online', 'example.com');
  await addPic('photo', 'Not sure');
  ok(g.text().includes('3 of '), 'three pictures stowed (online one needed a source)');
  g.d.querySelectorAll('.card:not(.prev)')[0].click(); await wait(30);
  ok(g.text().includes('Unknown, so private') || g.text().includes('Private use only'), 'picture detail shows the ship\'s rules');
  g.click('Make it a favourite'); await wait(80); ok(g.text().includes('Captain\u2019s favourite'), 'favourite toggles');
  g.click('Rename'); await wait(20); await g.dialog('Pigeon', 'Save'); await wait(80); ok(g.text().includes('Pigeon'), 'picture can be renamed');
  g.click('Stow in'); await wait(20); await g.dialog(null, 'Birds'); await wait(80); ok(g.text().includes('Birds'), 'picture can be stowed in a cabin');
  g.click('Throw overboard'); await wait(20); await g.dialog(null, 'Throw overboard'); await wait(100); ok(g.text().includes('2 of '), 'picture can be thrown overboard');
  // limit and warning
  const P = G._t.P; while (P.length < G.WARN) P.push({ id: 'f' + P.length, title: 'f', blob: new g.dom.window.Blob(['x']), src: 'mine', cab: null, at: 1 });
  g.d.querySelector('.back').click(); await wait(30); g.click("Captain's Gallery"); await wait(100);
  ok(g.text().includes('nearly full') && g.text().includes('Google Drive'), 'warning appears at ' + G.WARN + ' pictures and mentions Google Drive');
  while (P.length < G.MAX) P.push({ id: 'g' + P.length, title: 'g', blob: new g.dom.window.Blob(['x']), src: 'mine', cab: null, at: 1 });
  g.d.querySelector('.back').click(); await wait(30); g.click("Captain's Gallery"); await wait(100);
  ok(g.text().includes('gallery is full') && g.text().includes('Gallery full: export first'), 'at ' + G.MAX + ' pictures the gallery is full');
  g.click('Gallery full'); await wait(30); ok([...g.d.querySelectorAll('.sheet')].length === 1, 'adding is blocked with a message'); await g.dialog(null, 'OK');
  ok(G._t.crc(new TextEncoder().encode('123456789')) === 0xCBF43926, 'zip CRC32 is correct');
  const zp = G._t.zip([{ n: 'a.txt', d: new TextEncoder().encode('hi') }]); ok(new DataView(zp[0]).getUint32(0, true) === 0x04034b50 && new DataView(zp[zp.length - 1]).getUint32(0, true) === 0x06054b50 && new DataView(zp[zp.length - 1]).getUint16(10, true) === 1, 'zip has valid headers and one file');

  // Dec 2026: simplified home (4 big tiles + 2 small, nautical icons)
  const hm = boot(); await wait(600);
  ok(hm.d.querySelectorAll('.tiles .tile').length === 4 && hm.d.querySelectorAll('.minis .mini').length === 2, 'home has 4 big tiles and 2 small buttons');
  ok(hm.d.querySelectorAll('.tile svg, .mini svg').length === 6, 'every home button has a drawn nautical icon');

  // Dec 2026: Castle & Princess pieces
  const r = boot(); await wait(600);
  const rc = () => r.d.querySelectorAll('.stage svg [data-id]').length;
  r.click('Drawing Table'); await wait(40);
  r.click('Blocky Princess'); await wait(20); ok(rc() === 9, 'Blocky Princess adds 9 parts (hair, torso, legs, gown, arms, head, tiara)');
  r.click('🤴 Blocky Prince'); await wait(20); ok(rc() === 17, 'Blocky Prince adds 8 parts (cape, torso, legs, arms, head, crown)');
  r.click('Items'); await wait(20); r.click('Castle & Princess'); await wait(20);
  const names = ['Fairy-tale castle', 'Princess tower', 'Castle wall', 'Castle gate and drawbridge', 'Royal throne', 'Princess tiara', 'Magic wand', 'Glass slipper', 'Royal coach', 'Friendly dragon', 'Royal banner', 'Party flags', 'Rainbow', 'Firework', 'Confetti'];
  ok(names.every(n => r.d.querySelector('[aria-label="' + n + '"]')), 'all 15 castle & princess items are in the category');
  r.click('Fairy-tale castle'); await wait(20); ok(rc() === 18, 'tapping the castle adds it to the canvas');
  r.click('Rainbow'); r.click('Confetti'); r.click('Firework'); await wait(20); ok(rc() === 21, 'rainbow, confetti and firework can be added');
  const sv = r.d.querySelector('.stage svg').outerHTML; ok(!/undefined|NaN/.test(sv), 'castle scene draws without undefined or NaN');
  const inp = r.d.querySelector('input.srch'); r.fire(inp, 'princess'); await wait(20);
  ok(r.d.querySelector('[aria-label="Princess tiara"]') && r.d.querySelector('[aria-label="Fairy-tale castle"]'), 'searching "princess" finds castle pieces');
  r.click('Scenes'); await wait(20); ok(r.text().includes('Kingdom') && /Kingdom.*0\/14/.test(r.text()), 'Kingdom scene is listed and locked at 14');

  // Dec 2026: drawings autosave into the gallery; cabin picker when stowing
  const au = boot(); await wait(600); const AG = au.dom.window.Gallery;
  au.dom.window.Blob.prototype.arrayBuffer = au.dom.window.Blob.prototype.arrayBuffer || function () { return Promise.resolve(new ArrayBuffer(1)); };
  au.click('Drawing Table'); await wait(40); au.click('Birds & Cars'); await wait(10); au.click('Pigeon'); await wait(20);
  ok(AG._t.P.length === 0, 'nothing is saved to the gallery the instant a piece is added (waits for a pause)');
  await wait(2500);
  ok(AG._t.P.length === 1 && AG._t.P[0].cab === 'My creations' && AG._t.P[0].kind === 'draw' && AG._t.P[0].drawId, 'drawing auto-saves into the gallery cabin My creations');
  const k1 = AG._t.P[0].drawId; au.click('Beetle car'); await wait(2500);
  ok(AG._t.P.length === 1 && AG._t.P[0].drawId === k1, 'more drawing updates the same gallery picture (no duplicates)');
  au.click('Stow it'); await wait(300);
  ok(AG._t.P.length === 1 && AG._t.P[0].drawId === k1, 'stowing keeps one gallery picture, linked to the same drawing');
  await wait(2200); ok(AG._t.P.length === 1, 'no stray duplicate after stowing');
  try { au.click('Promenade'); } catch (e) {} await wait(30); au.click('Drawing Table'); await wait(40); au.click('Birds & Cars'); await wait(10); au.click('Pigeon'); await wait(2500);
  ok(AG._t.P.length === 2, 'a new drawing gets its own gallery picture');
  au.click('Start again'); await wait(20); await au.dialog(null, 'No, wipe'); await wait(150);
  ok(AG._t.P.length === 1, 'wiping a draft removes its auto-saved gallery picture');
  // cabin picker
  try { au.click('Promenade'); } catch (e) {} await wait(30); au.click("Captain's Gallery"); await wait(150); au.click('Stow a picture'); await wait(20);
  au.click('iPad Photos'); const ci = au.d.querySelectorAll('input[type=file]')[1];
  Object.defineProperty(ci, 'files', { value: [new au.dom.window.File(['x'], 'p.jpg', { type: 'image/jpeg' })], configurable: true });
  ci.dispatchEvent(new au.dom.window.Event('change')); await wait(250); au.click('I did'); await wait(20);
  ok(au.text().includes('Which cabin?') && au.text().includes('Birds') && au.text().includes('New cabin'), 'stow screen asks which cabin');
  au.click('Birds'); await wait(20); au.click('Stow it'); await wait(250);
  const bp = AG._t.P.find(p => p.kind === 'photo');
  ok(bp && bp.cab === 'Birds' && au.text().includes('Birds'), 'picture chosen for Birds is stowed in Birds, not the Cargo Hold');

  // Full storage: every write aborts, the way a quota error does
  process.on('unhandledRejection', e => { if (!/Storage is full/.test(e && e.message)) { console.error(e); process.exit(1); } });
  const fs1 = boot(); await wait(600);
  const proto = fi.IDBObjectStore.prototype, realPut = proto.put;
  fs1.click('Quick Notes'); await wait(60);
  proto.put = function (v) { const r = realPut.call(this, v); this.transaction.abort(); return r; };
  const ta = fs1.d.querySelector('textarea'); ta.value = 'keep me';
  fs1.click('Pin it'); await wait(200);
  ok(fs1.d.getElementById('shipwarn') && fs1.d.body.textContent.includes('NOT SAVED'), 'full storage shows a warning');
  ok(fs1.d.querySelector('textarea').value === 'keep me', 'words stay on screen when the save fails');
  proto.put = realPut;
  fs1.click('Pin it'); await wait(300);
  ok(fs1.text().includes('keep me'), 'the note saves once space is back');

  console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
