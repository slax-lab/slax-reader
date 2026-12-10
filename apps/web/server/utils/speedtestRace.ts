export const SPEEDTEST_PATH = '/speedtest'

interface SpeedtestManifest {
  mirror: string
  assetsDir: string
  entry: string
  css: string[]
  preload: string[]
}

// Runs in the browser. Every first-screen file is fetched from the page origin and the mirror at once; the first
// complete body wins and the other request is aborted. The winning body is in the HTTP cache (the files are
// immutable), so the tags inserted afterwards reuse it. An import map gives every module one URL whichever host its
// importer came from, and later chunks use the host that won most files.
const loader = String.raw`(() => {
  const S = window.__slaxSpeedtest;
  const hosts = { origin: location.origin, mirror: S.mirror };
  const t0 = performance.now();
  const elapsed = () => Math.round(performance.now() - t0);
  const files = [...new Set([S.entry, ...S.preload, ...S.css])];
  const parsed = new Promise(resolve => document.readyState === 'loading' ? addEventListener('DOMContentLoaded', resolve, { once: true }) : resolve());

  const race = path => new Promise(resolve => {
    const row = { path, winner: 'origin', reason: 'race', hosts: {} };
    const controllers = {};
    let decided = false;
    const decide = (winner, reason) => {
      if (decided) return;
      decided = true;
      clearTimeout(timer);
      row.winner = winner;
      row.reason = reason;
      // A timed-out request is aborted on both hosts too: an unfinished fetch would hold the browser cache entry and
      // make the fallback tag wait behind it.
      for (const id in controllers) {
        if (row.hosts[id].state !== 'pending') continue;
        row.hosts[id].state = 'cancelled';
        controllers[id].abort();
      }
      resolve(row);
    };
    const timer = setTimeout(() => decide('origin', 'timeout'), 10000);
    for (const id in hosts) {
      const result = row.hosts[id] = { state: 'pending' };
      const controller = controllers[id] = new AbortController();
      fetch(hosts[id] + path, { mode: 'cors', credentials: 'same-origin', signal: controller.signal })
        .then(response => {
          if (!response.ok) throw response.status;
          return response.arrayBuffer();
        })
        .then(body => {
          result.state = 'complete';
          result.ms = elapsed();
          if (decided) return;
          row.bytes = body.byteLength;
          decide(id, 'race');
        })
        .catch(error => {
          if (result.state !== 'pending') return;
          result.state = 'failed';
          if (typeof error === 'number') result.status = error;
          if (Object.values(row.hosts).every(host => host.state === 'failed')) decide('origin', 'fallback');
        });
    }
  });

  const mount = (url, lazyBase) => {
    const head = document.head;
    const imports = { '#entry': url[S.entry] };
    for (const base of Object.values(hosts)) {
      imports[base + S.assetsDir] = lazyBase + S.assetsDir;
      for (const path of files) if (path.endsWith('.js')) imports[base + path] = url[path];
    }
    const map = document.createElement('script');
    map.type = 'importmap';
    map.textContent = JSON.stringify({ imports });
    head.appendChild(map);
    const styles = S.css.map(path => new Promise(done => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url[path];
      link.crossOrigin = 'anonymous';
      link.onload = link.onerror = done;
      head.appendChild(link);
    }));
    for (const path of S.preload) {
      const link = document.createElement('link');
      link.rel = 'modulepreload';
      link.href = url[path];
      link.crossOrigin = 'anonymous';
      head.appendChild(link);
    }
    Promise.all([...styles, parsed]).then(() => {
      const app = window.__NUXT__ && window.__NUXT__.config && window.__NUXT__.config.app;
      if (app && lazyBase !== hosts.origin) app.cdnURL = lazyBase;
      const script = document.createElement('script');
      script.type = 'module';
      script.src = url[S.entry];
      script.crossOrigin = 'anonymous';
      head.appendChild(script);
    });
  };

  Promise.all(files.map(race)).then(rows => {
    const mirrorWins = rows.filter(row => row.winner === 'mirror').length;
    const lazyHost = mirrorWins * 2 > rows.length ? 'mirror' : 'origin';
    Object.assign(S, { hosts, files: rows, readyMs: elapsed(), lazyHost });
    mount(Object.fromEntries(rows.map(row => [row.path, hosts[row.winner] + row.path])), hosts[lazyHost]);
  });
})()`

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Replaces the first-screen asset tags of the head with the race loader. Returns undefined, leaving the page to load
// normally, when the head does not have the expected import map and entry script.
export function injectSpeedtestRace(head: string, mirror: string, assetsDir: string): string | undefined {
  const manifest: SpeedtestManifest = { mirror: mirror.replace(/\/$/, ''), assetsDir, entry: '', css: [], preload: [] }
  const marker = '<!--slax-speedtest-race-->'
  const dir = escapeRegExp(assetsDir)
  let importMap = false
  let rewritten = head.replace(/<script type="importmap">[^<]*<\/script>/, () => {
    importMap = true
    return marker
  })
  rewritten = rewritten.replace(/<link\b[^>]*>/g, tag => {
    if (/\brel="prefetch"/.test(tag)) return ''
    const href = tag.match(new RegExp(`\\bhref="(${dir}[^"]+)"`))?.[1]
    if (!href) return tag
    if (/\brel="stylesheet"/.test(tag)) manifest.css.push(href)
    else if (/\brel="modulepreload"/.test(tag)) manifest.preload.push(href)
    else return tag
    return ''
  })
  rewritten = rewritten.replace(new RegExp(`<script\\b[^>]*\\btype="module"[^>]*\\bsrc="(${dir}[^"]+\\.js)"[^>]*><\\/script>`), (_, src: string) => {
    manifest.entry = src
    return ''
  })
  if (!importMap || !manifest.entry) return undefined
  const script = `<script data-cfasync="false" id="slax-speedtest-race">window.__slaxSpeedtest=${JSON.stringify(manifest).replace(/</g, '\\u003c')};${loader}</script>`
  return rewritten.replace(marker, () => script)
}
