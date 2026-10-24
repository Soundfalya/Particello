// Banco de rendimiento y regresión del Note-Namer.
// Uso: node bench/bench.js [--out resultados.json] [--shots dir] [--timeout s] [partitura.txt ...]
// Sin argumentos usa todas las partituras de app/lib. Sirve app/ por HTTP local y
// reemplaza los CDN por vendor/ (funciona sin red).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
const ROOT = path.resolve(__dirname, '..'), APP = path.join(ROOT, 'app'), VENDOR = path.join(ROOT, 'vendor');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const LIMIT = +(opt('--timeout') || 90) * 1000;
const OUT = opt('--out') || path.join(ROOT, 'bench', 'resultados.json'), SHOTS = opt('--shots');
const files = args.length ? args : fs.readdirSync(path.join(APP, 'lib')).filter(f => f.endsWith('.txt')).map(f => path.join(APP, 'lib', f));
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.ttf':'font/ttf', '.txt':'text/plain', '.png':'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(APP, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(APP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const MOVES = [[1, 1], [1, -1], [5, 1], [5, -1], [9, 1]]; // [compás, dirección]
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const b = await pw.chromium.launch(), results = [];
  for (const f of files) {
    const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
    await p.route(/^https:\/\/(cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)\//, rt => { const n = rt.request().url().split('/').pop(), v = path.join(VENDOR, n);
      return fs.existsSync(v) ? rt.fulfill({ path: v, contentType: 'text/javascript' }) : rt.abort(); });
    await p.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, rt => rt.abort());
    await p.goto(`http://localhost:${port}/note-namer.html`); await p.waitForFunction(() => window.opensheetmusicdisplay, null, { timeout: 30000 });
    const name = path.basename(f), b64 = fs.readFileSync(f, 'utf8').trim();
    const res = await Promise.race([new Promise(r => setTimeout(() => r({ error: 'más de ' + LIMIT / 1000 + ' s' }), LIMIT)), p.evaluate(async ([b64, name, MOVES]) => {
      const O = opensheetmusicdisplay, P = O.OpenSheetMusicDisplay.prototype, D = O.VexFlowMusicSheetDrawer.prototype, T = {};
      const reset = () => Object.assign(T, { renders: 0, renderMs: 0, drawMs: 0, loads: 0, loadMs: 0 });
      const wrap = (o, k, n, ms) => { const f = o[k]; o[k] = function () { const t = performance.now(), x = f.apply(this, arguments);
        const end = () => { if (n) T[n]++; T[ms] += performance.now() - t; }; if (x && x.then) return x.then(v => (end(), v)); end(); return x; }; };
      wrap(P, 'render', 'renders', 'renderMs'); wrap(P, 'load', 'loads', 'loadMs'); wrap(D, 'drawSheet', null, 'drawMs');
      const sha = async s => { const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(h)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join(''); };
      // hash: el SVG tal cual. hashN: sin ids automáticos de VexFlow y con las coordenadas a 0,01 px, porque redibujar
      // deja diferencias de 1e-14 que dependen de cuántas veces se dibujó antes (no se ven, pero cambian el hash)
      const norm = s => s.replace(/ id="[^"]*"/g, '').replace(/-?\d+\.\d+(e-?\d+)?/g, m => { const v = (+m).toFixed(2); return v === '-0.00' ? '0.00' : v; });
      const hash = async () => { const s = [...document.querySelectorAll('#sheet svg')].map(x => x.outerHTML).join(''); return { hash: await sha(s), hashN: await sha(norm(s)) }; };
      const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), text = await readFile(new File([u], name.replace(/\.txt$/, '.mxl')));
      reset(); let t = performance.now();
      try { await load(text, name); } catch (e) { return { error: String(e) }; }
      if (!osmd || !osmd.GraphicSheet) return { error: 'no dibujó' };
      const gs = osmd.GraphicSheet, out = { measures: gs.MeasureList.length, pages: gs.MusicPages.length, systems: systems().length,
        svgNodes: document.querySelectorAll('#sheet svg *').length, zoom, tight, perSys, breaks: systems().join(' '), load: { ms: performance.now() - t, ...T }, ...(await hash()), moves: [] };
      for (const [i, dir] of MOVES) { if (i >= gs.MeasureList.length) continue; sel = { a: i, b: i }; reset(); t = performance.now();
        await moveSel(dir); out.moves.push({ measure: i + 1, dir, ms: performance.now() - t, ...T, systems: systems().length, pages: osmd.GraphicSheet.MusicPages.length, zoom, tight, breaks: systems().join(' '), ...(await hash()) }); }
      // el XML que se descarga y el del PDF deben llevar los saltos movidos
      if (typeof fresh === 'function') fresh(); out.exportOk = view === addNames(src).view;
      return out; }, [b64, name, MOVES]).catch(e => ({ error: String(e).slice(0, 120) }))]);
    const r = JSON.parse(JSON.stringify(res, (k, v) => typeof v === 'number' ? Math.round(v) : v)); r.file = name; results.push(r);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.locator('#sheet').screenshot({ path: path.join(SHOTS, name.replace(/\.txt$/, '.png')) }).catch(() => {}); }
    const mv = (r.moves || []).map(m => m.ms), worst = mv.length ? Math.max(...mv) : 0;
    console.log(`${name.slice(0, 48).padEnd(48)} ${r.error ? 'ERROR ' + r.error : `carga ${r.load.ms}ms (${r.load.renders} render)  mover peor ${worst}ms  máx renders ${Math.max(0, ...(r.moves || []).map(m => m.renders))}`}`);
    await p.close().catch(() => {});
  }
  const ok = results.filter(r => !r.error), all = ok.flatMap(r => r.moves.map(m => m.ms)).sort((a, b) => a - b), q = x => all[Math.min(all.length - 1, Math.floor(x * all.length))] || 0;
  const summary = { scores: results.length, errors: results.length - ok.length, moveP50: q(.5), moveP95: q(.95), moveMax: all[all.length - 1] || 0,
    loadP50: ok.map(r => r.load.ms).sort((a, b) => a - b)[Math.floor(ok.length / 2)] || 0 };
  console.log('\nResumen', JSON.stringify(summary));
  fs.writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString(), summary, results }, null, 1));
  await b.close(); srv.close(); })();
