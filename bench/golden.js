// Pruebas golden de las funciones puras del Note-Namer: addNames() y parseScore().
// Uso: node bench/golden.js            compara contra bench/golden.json (sale con código 1 si algo cambió)
//      node bench/golden.js --update   vuelve a generar bench/golden.json
//      node bench/golden.js --dump dir guarda el XML de los casos que cambiaron, para compararlos a mano
//      node bench/golden.js [partitura.txt ...]  solo esas partituras
// No dibuja nada: carga la página, lee cada partitura y llama a las funciones con varias combinaciones
// de opciones. Cada salida se resume en un hash SHA-1, más los conteos, para que una diferencia se vea al tiro.
const http = require('http'), fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
const ROOT = path.resolve(__dirname, '..'), APP = path.join(ROOT, 'app'), VENDOR = path.join(ROOT, 'vendor');
const args = process.argv.slice(2), flag = k => { const i = args.indexOf(k); if (i < 0) return false; args.splice(i, 1); return true; },
  opt = k => { const i = args.indexOf(k); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const UPDATE = flag('--update'), DUMP = opt('--dump'), GOLDEN = opt('--golden') || path.join(ROOT, 'bench', 'golden.json');
const files = args.length ? args : fs.readdirSync(path.join(APP, 'lib')).filter(f => f.endsWith('.txt')).sort().map(f => path.join(APP, 'lib', f));
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.ttf':'font/ttf', '.txt':'text/plain' };
// combinaciones de opciones: cada una cubre una rama de addNames()
const CASES = {
  base:      {},                                  // lo que ve el usuario al abrir: nombres en solfeo, llenar hoja
  abc:       { mode: 'abc' },                     // nombres en letras
  original:  { fill: false },                     // saltos de línea del archivo
  tidy:      { fill: false, tidy: true },         // ordenar por secciones
  sinSilen:  { noRests: true },                   // sin bloques de silencios
  tres:      { perSys: 3, force: [5] },           // 3 compases por línea y un corte forzado
  editado:   { edits: [3, 7] },                   // saltos movidos a mano con las flechas
  solo0:     { solo: 0 },                         // particella del primer instrumento
  solo1:     { solo: 1 },                         // particella del segundo (si existe)
};
const srv = http.createServer((q, r) => { const f = path.join(APP, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(APP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const b = await pw.chromium.launch(), p = await b.newPage();
  await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)\//, rt => { const n = rt.request().url().split('/').pop(), v = path.join(VENDOR, n);
    return fs.existsSync(v) ? rt.fulfill({ path: v, contentType: 'text/javascript' }) : rt.abort(); });
  await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, rt => rt.abort());
  await p.goto(`http://localhost:${port}/note-namer.html`); await p.waitForFunction(() => window.JSZip && typeof addNames === 'function', null, { timeout: 30000 });
  const old = fs.existsSync(GOLDEN) ? JSON.parse(fs.readFileSync(GOLDEN, 'utf8')).scores : {}, now = {};
  let bad = 0, t0 = Date.now();
  for (const f of files) {
    const name = path.basename(f), b64 = fs.readFileSync(f, 'utf8').trim();
    const r = await p.evaluate(async ([b64, name, CASES, dump]) => {
      const sha = async s => { const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 16); };
      const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), text = await readFile(new File([u], name.replace(/\.txt$/, '.mxl')));
      const res = { text: await sha(text), parse: null, cases: {} }, raw = {};
      // parseScore: los números se redondean para que el hash no dependa de decimales de punto flotante
      try { const sc = parseScore(text), j = JSON.stringify(sc, (k, v) => typeof v === 'number' ? +v.toFixed(6) : v);
        res.parse = { parts: sc.parts.length, notes: sc.parts.reduce((a, x) => a + x.notes.length, 0), tempo: sc.tempo, hash: await sha(j) }; raw.parse = j; }
      catch (e) { res.parse = { error: String(e).slice(0, 120) }; }
      for (const [k, c] of Object.entries(CASES)) {
        if (c.solo >= (res.parse.parts || 0)) continue;
        // mismo estado que deja load() al abrir una partitura, más las opciones del caso
        src = text; fname = name.replace(/\.txt$/, ''); mode = c.mode || 'sol'; fill = c.fill !== false; tidy = !!c.tidy; noRests = !!c.noRests;
        perSys = c.perSys || 4; FORCE = new Set(c.force || []); solo = c.solo != null ? c.solo : -1; EDITS = {}; if (c.edits) EDITS[solo] = new Set(c.edits); BRK = [];
        try { const o = addNames(text);
          res.cases[k] = { n: o.n, fixed: o.fixed, brk: BRK.join(','), xml: await sha(o.xml), view: await sha(o.view) }; if (dump) raw[k] = o.view; }
        catch (e) { res.cases[k] = { error: String(e).slice(0, 120) }; }
      }
      return { res, raw: dump ? raw : null };
    }, [b64, name, CASES, !!DUMP]);
    now[name] = r.res;
    const prev = old[name], diff = [];
    if (!UPDATE && prev) {
      if (prev.text !== r.res.text) diff.push('lectura');
      if (JSON.stringify(prev.parse) !== JSON.stringify(r.res.parse)) diff.push('parseScore');
      for (const k of new Set([...Object.keys(prev.cases), ...Object.keys(r.res.cases)]))
        if (JSON.stringify(prev.cases[k]) !== JSON.stringify(r.res.cases[k])) diff.push(k);
    } else if (!UPDATE) diff.push('sin golden');
    if (diff.length) { bad++; if (DUMP && r.raw) { const d = path.join(DUMP, name.replace(/\.txt$/, '')); fs.mkdirSync(d, { recursive: true });
      for (const [k, v] of Object.entries(r.raw)) fs.writeFileSync(path.join(d, k + (k === 'parse' ? '.json' : '.xml')), v); } }
    const c = r.res.cases.base || {};
    console.log(`${name.slice(0, 48).padEnd(48)} ${c.error ? 'ERROR ' + c.error : `${String(c.n).padStart(5)} notas  ${Object.keys(r.res.cases).length} casos`}  ${UPDATE ? '' : diff.length ? 'CAMBIÓ: ' + diff.join(', ') : 'ok'}`);
  }
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (UPDATE) { fs.writeFileSync(GOLDEN, JSON.stringify({ date: new Date().toISOString(), cases: CASES, scores: now }, null, 1)); console.log(`\nGolden guardado en ${path.relative(ROOT, GOLDEN)} (${files.length} partituras, ${secs} s)`); }
  else console.log(`\n${bad ? bad + ' partituras cambiaron' : 'Todo igual'} (${files.length} partituras, ${secs} s)`);
  await b.close(); srv.close(); process.exit(bad && !UPDATE ? 1 : 0); })();
