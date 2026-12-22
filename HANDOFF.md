# J.J.'s Ship Log v2 — handoff

A single-file, ocean-liner-themed capture app for Jitiya's son: pin quick notes, draw with a Roblox-style block kit, write Feynman-style diary pages, sort everything into shelves later, earn miles/coal, spend coal in a shop, and back up with a LINE-friendly code. Written Oct 2026.

## Files
| File | Purpose |
|---|---|
| `gallery.js` | **Captain's Gallery** (Dec 2026). Loaded by `index.html` with `<script src="gallery.js">`. Deploy it next to `index.html`. |
| `index.html` | The main app (plain JavaScript + CSS, **no libraries, no CDN, no build step**). Deploy this. |
| `legacy/classic.html` | The old v1 app (React/Babel). Reference only; v2 does not need it. v2 imports its data once (see Migration). |
| `verify.js`, `package.json` | Smoke tests (jsdom + fake-indexeddb). `npm install && npm run verify` |
| `HANDOFF.md` | This file |

Deploy: replace `index.html` on Vercel. If the new site has the same domain as the old one, the old v1 localStorage data (topics, entries, sketchbook, ledger) is imported automatically on first open.

## Screens (all in `index.html`)
Promenade Deck (home, rank HUD) · Captain's Quick Notes + Notice Board · Captain's Log (diary page) · Captain's Drawing Table · shelves (Note Cabins / Chart Room / Library, with the Cargo Hold = unsorted) · Purser's Shop · Lifeboat (backup) · note editor · picture viewer.

Theme words: Cargo Hold = unsorted, cabin / chart folder / shelf = collection, "Stow it" = save, "Throw overboard" = delete, Lifeboat = backup.

## Code layout (top to bottom)
1. CSS (colour tokens in `:root`: navy, brass, cream, red, sea)
2. Helpers: `h()` element builder, `fill()`, in-page dialogs `ask / say / askText`, `toast`, ranks, `award()`, `scoreLog()`, `hud()`, `owns()`, `bal()`
3. Storage (IndexedDB wrappers `all/put/del/putMany/getMeta/setMeta`, with an in-memory fallback if IndexedDB is blocked)
4. `migrate()` from v1
5. Lifeboat code (`makeParts`, `restoreCode`, `mergeIn`)
6. `/*SHAPES*/ … /*END*/` block: palettes, paper and outfit catalogs, `D` (shape drawings), `DEF` (default colours), `figParts`, `sceneSvg`
7. Views: `home`, `quick`, `shelfView`, `logPage`, `tablePage`, `shop`, `lifeboat`, `notePage`, `picPage`, `render`

## Data model (IndexedDB `shiplog2`, version 1)
- `items` (key `id`): `{ id, type: 'note'|'drawing'|'log', text, title?, collectionId|null, createdAt, color? (notes: paper index into `NOTEC`, 7 colours), pin? (notes: pin index into `PINC`, 8 colours, default 0 = red), data? (log fields), scene? (drawings), image? (old v1 pictures), earned? (logs), sorted? }`
- `cols` (key `id`): `{ id, name, kind: 'note'|'drawing'|'log' }`
- `meta` (key `k`): `migrated`, `ledger {miles, coal, stars}`, `owned [ids]`, `draft`, `logdraft`, `drawdraft`, `lastBackup`
- Log `data` fields: `date, title, eli10, why, steps, example, bug, fix, q1, q2, q3, summary` (old v1 entries may also carry `sketchImage`, `sketchNote`).
- Drawing `scene`: array of objects `{ id, k, x, y, r, s, c, g? , e?, d?, w?, fx?, fy? }` (`fx`/`fy` = 1 when mirrored left-right / up-down; drawn as `scale(s*±1 s*±1)` inside `objSvg`) in an 800×600 space. `k` is a shape kind (key of `D`) or `'path'` (freehand: `d` path, `w` width; `e:1` = eraser stroke) or `'bg'` (paper id in `c`). `g` groups the parts of a figure. Drawings are vector data, so they fit in the Lifeboat code.

## Scoring (one-way ratchet: totals never go down)
- Rank up every 150 miles: Cabin boy, Deckhand, Able seaman, Petty officer, Bosun, First mate, Chief officer, Staff captain, Captain, Commodore, then numbered.
- Captain's Log: 7 checkpoints (briefing, engine room, ports of call, sightings, SOS+fix, bottle questions, manifest): 15 miles + 5 coal each; all 7 adds 30 miles + 20 coal. Stars: 1 (≥2), 2 (≥5), 3 (7). Editing a log awards only the increase over what it already earned (`item.earned`).
- Quick note: +2 miles, +1 coal. New drawing: +8 miles, +10 coal.
- Stowing an item from the Cargo Hold into a shelf for the first time: +3 coal each (`item.sorted` prevents repeats).
- Deleting never removes anything already earned.
- Coal shown = `ledger.coal` minus the prices of owned shop items (`bal()`).

## Shop (catalog lives in the SHAPES block: `OUT` outfits, `PAPERS` papers)
Outfits: Sailor suit 20, Engineer 30, Scientist 30, Wizard 40, Royal knight 50, Astronaut 60 (Deckhand free). Papers: Ocean chart 20, Graph paper 25, Sunset 25, Night sky 30, Blueprint 35 (Parchment free). Buying has no confirmation step. Papers define a flat `base` colour (the eraser paints with it) plus an `ov` overlay drawn on top.

## Drawing Table tabs (arrays in `TABS`)
Crew (+ Blocky Captain / Captainess buttons and outfit chips) · Shapes · Nautical · Vehicles · Animals · Space · RPG · Engineer · Science · Food · Paper.
To add an item: add a drawing function to `D` (centred on 0,0, about ±50 units), a colour in `DEF`, and its name to a `TABS` list. Check it renders by drawing it into a test SVG.

## Lifeboat code
Text parts like `LIFEBOAT|<setId>|<i>|<n>|<data>`, 2500 characters each (`PART`), so each part fits a LINE message (the exact LINE limit has not been confirmed; lower `PART` if one is rejected). Payload `{v:1, cols, items, ledger, owned}` → JSON → gzip (flag `z`, or `r` raw if unsupported) → base64url. Old flat pictures (`image`) are excluded because they are too big; the "Save backup file" button includes everything. Restore **merges**: adds missing ids only, ledger takes the max per field, owned items are unioned.

## Decisions and lessons (please keep)
- Plain JS, one file, nothing loaded from a CDN. (v1's CDN/Babel setup caused deployment failures.)
- **Never use `alert`, `confirm` or `prompt`**: some browsers and preview frames block them silently. Use `say`, `ask`, `askText`.
- **Never pass arrays to `element.replaceChildren(...)`**; use `fill(el, ...children)`. This bug turned toolbars into "[object HTMLButtonElement]".
- Do not store anything with `localStorage` except the one-time v1 import. Use the IndexedDB helpers.
- When editing with scripted string replaces, assert each match is unique and re-run `verify.js`: a regex once deleted the whole Lifeboat function and the page rendered blank.
- Keep it fast and low-friction: write first, sort later; autosave drafts; big tap targets; one thing per screen.

## Oct 2026 update (changes requested after J.J. tested v2)
- **Note colours:** `notePicker()` (paper colour + pin colour swatches with a live preview) is on Quick Notes (choice is remembered for the session in `qCol`/`qPin`) and on the Edit note page. Cards set `--pc` for the pin colour. Old notes without `pin` stay red.
- **Save picture (Drawing Table):** the button now opens `picSheet()` with a preview and iPad steps. Where the browser supports file sharing (`navigator.canShare({files})`) it offers **Save to Photos / Share** (share sheet → Save Image); otherwise the instructions say to press and hold the picture. A plain file download remains as a fallback.
- **Direction + flip:** when a piece is selected, a 3×3 compass (`DIRS`) sets its rotation to 0/45/…/315° (⬆ = the way it first appeared) and two buttons flip it left-right / up-down. Figures turn and flip as a whole (or one part when "One part" is on). Flip mirrors positions about the figure's centre, negates `r` and toggles `fx`/`fy`. The old ⟲ ⟳ 15° turn buttons stay.
- `verify.js` now stubs `TextEncoder`, `Image` and canvas so it runs on current Node; new checks cover note/pin colours, the 8 directions, flips, undo, and the Save picture sheet. The Quick Notes page now has a preview `.card.prev`, so tests select `.card:not(.prev)`.
- Not tested on a real iPad: the Photos share sheet and long-press save (jsdom can't). Please try both once.

## Oct 2026 update 2 (home layout, ship name, copy/export)
- **Ship name:** editable. Stored in meta `shipname` (`S.shipName`, default `DEFNAME` = "J.J.'s Ship Log"); `shipName()` returns it, `renameShip()` opens the in-page `askText` dialog (max 40 chars; empty = default) and also sets `document.title`. It is included in the Lifeboat code and backup file (`name`); restore only applies it if the device still has the default name.
- **Home header:** inline-SVG ocean liner (`linerArt()`), then one changeable ship emoji (meta `shipemoji`, `S.shipEmoji`, default 🚢, list `EMOS`) in front of the name, with a ✏️ button. `renameShip()` opens one dialog with the name box, an emoji grid and a "type your own emoji" box (first emoji only, via `firstEmoji`). The emoji is also in the Lifeboat code/backup (`emoji`).
- **Home order:** header, banners, then Quick Notes / Drawing Table / Captain's Log / Shop / Lifeboat buttons, and at the bottom "Ship status and shelves" (rank HUD, Note Cabins / Chart Room / Library tiles).
- **Copy / export of text:** `textTools(getText, getTitle)` adds 📋 Copy (`copyText`, clipboard API with `execCommand` fallback), 📤 Share (only where `navigator.share` exists, so the iPad share sheet can send to LINE/Teams) and 💾 Save .txt (`saveTextFile`) on Quick Notes and on Edit note (title + blank line + text).
- `verify.js` has new checks for the above.

## Oct 2026 update 3 (mushroom characters, scenes, emoji, landmarks)
- **Mushroom Boy / Mushroom Girl** buttons (Crew tab): `figParts(fem, outfit, mush)` puts the generic spotted `mushcap` hat (red, colour changeable) on the figure; `mushcap` is also a loose piece in Crew. Astronaut helmet keeps its helmet.
- **Scene papers:** Garden, City, Countryside (free) in the Paper tab. `PAPERS` entries may now have `art` (SVG drawn *behind* objects) besides `ov` (drawn on top). Shop lists only papers with `price>0`.
- **Eraser is now a real eraser:** `layers()` in `sceneSvg` turns `e:1` strokes into an SVG `<mask>` over everything drawn before them (unique ids `emN`), so it reveals the scene instead of painting a flat colour. Old drawings still render.
- **New tabs:** Platformer (original generic items: spotted mushroom, mushroom house, brick, star block, pipe, grass platform, cloud, hill, goal flag + coin/star/heart), Landmarks (SVG: Eiffel, pyramids, Big Ben, Taj Mahal, Pisa, Opera House, Wat Arun + emoji 🗽🗿🗻🏯⛩️🕌🛕🏰🎡), Plants (emoji), City (emoji).
- **Emoji pieces:** tray keys starting `e:` create `{k:'emo', t:'🌳'}`; `D.emo(c,o)` draws a `<text>`. `D[k]` functions now receive the whole object as a 2nd argument. Emoji ignore the colour swatches (they keep their own colours) but can be moved, turned, flipped and resized. Emoji look depends on the device font (Apple emoji on iPad); the Lifeboat code stores just the character.
- **Copyright note:** Platformer items are deliberately generic (no Mario/Toad/Goomba/Koopa characters, no “?” block, no M cap, no moustache, no green warp pipe colour or character faces). Keep new items original in that spirit.
- Not tested on a real iPad: emoji in the saved PNG (canvas render of the SVG) — please check once that emoji appear in “Save picture”.

## Oct 2026 update 4 (tidier Drawing Table, locked scenes)
- **Three sections** in the Drawing Table (`sec`): 👥 Characters (figure buttons, outfits, body pieces), 🧩 Items (all pre-made items), 🖼️ Scenes (papers/backgrounds). Replaces the old one-row-of-tabs; the Paper tab is now Scenes.
- **Items section:** search box (`.srch`, matches category, name, `NAMES`/`EN` keywords, country names, emoji), tappable suggestion words (`SUGG`), scrolling category chips (`CATS`) and a fixed-height scrolling grid (`.tgrid`, 230px). Emoji keywords live in `EN` (key `e:<emoji>`); add a keyword there when adding an item. Search ignores the category; “All” and search de-duplicate items that sit in two categories.
- **Locked scenes:** Garden needs 3, City 6, Countryside 10 saved notes + drawings (`need` in `PAPERS`; `made()`, `sceneOpen()`, `checkScenes()`). Locked chips show 🔒 and progress (e.g. 3/6); tapping explains how many more to make. Unlocks are stored in meta `scenes` and never re-lock; they are re-derived from the item count, so a restored backup unlocks them too. `award()` runs the check and appends “🎉 New scene unlocked”. Coal-priced papers still work as before.
- `verify.js` tests the sections, search, suggestions, categories, and the locked → unlocked flow with a fresh app.

## Nov 2026 update 5 (Start again, Birds & Cars build kits)
- **🆕 Start again** (Drawing Table header, `fresh()`): on an empty table it just resets. Otherwise a dialog asks "keep this draft in your Sketchbook?": **Yes, stow it first** (`saveNow()`: saves, or updates the picture being edited, with the usual +8 miles / +10 coal for a new drawing), **No, wipe it away**, or Cancel. Then the draft is cleared and `openTable(null)` opens a blank parchment page (`drawEdit` becomes null, so a picture that was being edited stays untouched in the Chart Room). `stowIt` now shares `saveNow()`.
- **New section 🐦 Birds & Cars** (`sec==='build'`, between Items and Scenes). Top: six **kits** (grouped, ready-made figures, preview drawn from the real parts): Pigeon (free), Beetle car (free), Dove (2 drawings), Camper van (3), Parrot (5), Race beetle (6). Below: **parts** with Bird / Car chips (`bp`): bird parts bbody, bhead, bbeak, beye, bwing, btail, bfoot, bpatch + locked bcrest (4), pbeak hooked beak (5), olive (2), nest (3), egg (3), feather (6); car parts cbody, ccabin, cwheel, chead, cbump + locked cstripe (4), cnum (6), csurf (4), cflower (5), vbody/vroof/vwin camper parts (3).
- **Unlocking** counts saved **drawings** (`drawn()`, type 'drawing'), not notes. `KITS` (with `need`, `box` = preview centre/size, `K` = placement scale, `p` = part list `[k,x,y,colour,scale,rotation]`), `LOCK` (part needs), `BPARTS`, `kitNeed()` live in the SHAPES block. `kitOpen(id)` = need met or id in meta `kits`. `checkKits()` runs in `award()` (message "New bird & car pieces unlocked: …") and when the table opens; unlocks persist in meta `kits` and are also re-derived from the drawing count, so a restored backup unlocks them again.
- Kits are placed as one group (`g`) so they move/turn/flip as a whole; "✋ One part" edits a single piece, and a colour swatch recolours the selected piece. Parts are normal `D` shapes (centred on 0,0, about ±55). Eye ignores colour.
- Adding a kit/part: add the shape to `D`, colour in `DEF`, name in `NAMES`, then a `KITS` entry (kit) or a `BPARTS` list + optional `LOCK` need (part). The Beetle car and Camper van are original generic round/boxy retro shapes with no badge or logo; keep it that way. "volkswagen" is not a search keyword in the Items search (these live only in Birds & Cars).
- `verify.js`: new checks for Start again (empty / cancel / wipe / keep + reward) and the kits (locked/free, unlock after 2 drawings, persistence, all six kits and all parts render).
- Not tested on a real iPad: touch layout of the kit buttons (two per row) and the look of the white-on-parchment dove. Please try once.

## Dec 2026 update 6 (Captain's Gallery, in its own file)
- **Why a separate file:** `gallery.js` keeps the big `index.html` from growing. Both files must be deployed together. `index.html` hands helpers to it through the `API` object (above `render()`) and `window.Gallery.page(API)`; view name `gallery`; home button "Captain's Gallery".
- **Own database:** IndexedDB `shiplog-gallery` (stores `pics`, `meta`). Pictures are NOT in `S.items` and NOT in the Lifeboat code (too big). The gallery tells J.J. to use Export instead.
- **Picture record:** `{id,title,blob(JPEG ≤1280px),src:'mine'|'online'|'game'|'unk',who,kind:'photo'|'draw',cab,fav,at}`. Cabins (collections) are names in meta `cabs` (defaults Birds, Games, My creations). `cab:null` = Cargo Hold.
- **Source rule:** online/game pictures cannot be stowed until a source (website or maker) is typed. "Not sure" is stowed as private, maker unknown.
- **Privacy:** every picture is redrawn through a canvas to a JPEG, which removes EXIF/GPS. Nothing is uploaded anywhere.
- **Size limit:** `MAX=100` pictures, warning from `WARN=80` (orange bar + banner mentioning Google Drive), at 100 adding is blocked. Change the two constants at the top of `gallery.js`.
- **Export:** "Export to Google Drive" builds one `.zip` (pictures + `sources.txt`) with a tiny built-in zip writer, then opens the iPad share sheet (Save to Files / Google Drive). If sharing is unavailable it downloads the file. Afterwards it asks whether to throw the exported pictures overboard to make room.
- **Rewards:** own picture +2 miles +2 coal; found-online with source +2 miles +3 coal; unknown +1 mile. Only the first 100 pictures ever stowed earn (`gcount`), so adding and deleting cannot farm coal.
- **Not built yet:** Ask to share + Harbour Master PIN (button says "coming soon"), Lookout mission, rename/delete cabins, My drawing to gallery is tested only with stubs. Not tested on a real iPad: photo picker, camera, share sheet to Google Drive, storage with ~100 photos.
- `verify.js` inlines `gallery.js` and has 17 new gallery checks.

## Dec 2026 update 7 (Castle & Princess)
- **New Items category 👑 Castle & Princess** (`TABS`): Fairy-tale castle (`palace`), Princess tower, Castle wall, Castle gate and drawbridge, Royal throne, Crown, Princess tiara, Magic wand, Glass slipper, Royal coach, Friendly dragon, Royal banner, Party flags (`bunting`), Rainbow, Firework, Confetti, gown, cape, old castle, plus emoji (🏰 👸 🤴 🦄 🧚 🔔 ✨ 🎆 🎇). Shapes are in the SHAPES block (block "Castle & Princess"), all free. Rainbow and confetti ignore the colour swatches. Search words (`EN`) include princess / castle / fairy tale / celebration.
- **Characters:** 👸 Blocky Princess and 🤴 Blocky Prince buttons (`figParts(fem,oid,mush,roy)`, roy 1 = princess with gown + tiara, 2 = prince with cape + crown). They ignore the shop outfit. Loose pieces tiara, crown, gown, cape are also in the Crew list.
- **Scene:** "Kingdom" (castle on a hill under a rainbow), locked until 14 notes + drawings (`need:14` in `PAPERS`, same rule as Garden 3 / City 6 / Countryside 10). Change the number to make it easier.
- `verify.js`: 10 new checks (figures, category, add pieces, search, locked scene). Not tested on a real iPad.

## Dec 2026 update 8 (simpler home, nautical icons)
- Home now shows 4 big square tiles (Quick Notes, Captain's Gallery, Drawing Table, Captain's Log) in a 2x2 grid, then two small buttons (Purser's Shop, Lifeboat), so every action is on the first screen. Liner picture is shorter and the subtitle is "Where to, Captain?". Status and shelves stay below.
- Icons are hand-drawn SVGs in `ICO` (message in a bottle, dividers, logbook with anchor, porthole, treasure chest, lifebuoy) instead of emoji. Tiles show "Unfinished drawing/page" when a draft is waiting; Lifeboat gets a red outline when a backup is due.
- Gallery: unselected chips now dark text on cream; Camera option no longer forces `capture`, so iPad offers Take Photo / Photo Library.

## Dec 2026 update 9 (drawing autosave to gallery, cabin picker)
- **Autosave:** every Drawing Table change (`commit()` -> `galAuto()`) is debounced 2 s, then `Gallery.autosave(API,key,scene)` renders a JPEG and writes ONE gallery picture per drawing (`drawId` = key) in cabin **My creations**, updating it in place. Key = `drawEdit` (existing drawing) or `S.drawKey` (meta `drawkey`, new draft). `saveNow()` makes the new item's id = `S.drawKey`, so the gallery picture stays linked after Stow. No coal/miles for autosaves (the drawing already earns +8/+10 on Stow) and they do not use `gcount`. Flushes when the page is hidden. Gallery full = skipped with one toast. "Start again -> wipe" of a new draft calls `Gallery.discard(key)`; wiping edits of an existing drawing re-syncs the gallery picture to the saved scene.
- **Still true:** the drawing itself (Sketchbook/Chart Room item) is saved only by Stow it; the gallery picture is a mirror. Deleting a drawing does not delete its gallery picture (the gallery is separate).
- **Cabin picker:** the Stow-a-picture screen now has "Which cabin?" (Cargo Hold, each cabin, New cabin). Default = the cabin currently being viewed. `save()` uses `a.cab`.
- `verify.js`: 9 new checks (131 total).

## Known gaps / ideas
- Not tested with real touch and Apple Pencil input; try drag, the gold rotate/resize dots, pen and eraser on the iPad first.
- No name box inside the Drawing Table (rename from the shelf).
- No "delete whole figure" button (delete each part, or undo).
- Old v1 pictures can be viewed and deleted but not edited.
- Ideas: more shop items (badges, ship colours), link a drawing to a Log entry, search, installable offline app (PWA), cloud sync (the earlier Google Sheets attempt was dropped).

## Verifying a change
`npm install && npm run verify` must print "All checks passed". It covers notes, log scoring, shop, drawing table, Lifeboat round trip, edit/rename/delete and shelf management. Also open the page once in a real browser.

## Starter prompt for the next conversation
> I'm continuing "J.J.'s Ship Log v2". I've attached the handoff zip. Please read HANDOFF.md first, keep the single-file / no-library / in-page-dialog rules, keep the ratchet scoring, and run `npm run verify` (or equivalent) before handing back any change. Next I'd like to: [describe the change].

## Dec 2026 update 10 (failed saves are no longer silent)
- `tx` (both files) now rejects on `onabort` (a quota error aborts the transaction; the main app had no handler, so saves hung silently), reopens the database once if Safari dropped it, and shows `window.ShipWarn` on any failed write.
- A warning also shows when storage cannot open (memory-only mode). Open timeout raised from 2.5 s to 10 s. Gallery autosave failures are no longer swallowed.
- Keep it that way: never add an empty `catch` around a save.
