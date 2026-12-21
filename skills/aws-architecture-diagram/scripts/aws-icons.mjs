#!/usr/bin/env node
// aws-icons.mjs: fetch, search and embed the official AWS Architecture Icons.
// Usage: fetch [--update] | find <term>... | embed <in.svg> <out.svg> | png <in.svg|page.html> <out.png> | drawio <in.src.svg> <out.drawio>
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PAGE = 'https://aws.amazon.com/architecture/icons/';
const CACHE = path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'aws-architecture-icons');
const CURRENT = path.join(CACHE, 'current');
// Workloads on Amazon EKS use the Kubernetes project's own icons (kubernetes/community), indexed as K8s_<kind>.
const K8S_DIR = path.join(CACHE, 'k8s');
const K8S_URL = 'https://raw.githubusercontent.com/kubernetes/community/master/icons/svg/resources/unlabeled/';
const K8S_KINDS = ['deploy', 'sts', 'ds', 'pod', 'job', 'cronjob', 'svc', 'ing', 'hpa', 'cm', 'secret', 'ns'];
const die = (msg) => { console.error(msg); process.exit(1); };

// The local copy: AWS_ICONS_DIR (an unzipped package anywhere on this machine) or the one `fetch` cached.
function iconsDir() {
  if (process.env.AWS_ICONS_DIR) return process.env.AWS_ICONS_DIR;
  if (!fs.existsSync(CURRENT)) return null;
  return path.join(CACHE, fs.readFileSync(CURRENT, 'utf8').trim());
}

// Downloads once. Later runs use the local copy and touch no network; `fetch --update` looks for a newer release.
async function fetchIcons(update) {
  const have = iconsDir();
  if (have && !update) return have;
  let zip = process.env.AWS_ICONS_ZIP; // a package the person downloaded by hand
  let release = zip?.match(/_(\d{8})/)?.[1] || 'local';
  if (!zip) {
    const res = await fetch(PAGE, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!res.ok) die(`GET ${PAGE} returned ${res.status}. Allow aws.amazon.com and d1.awsstatic.com, or set AWS_ICONS_ZIP.`);
    const url = (await res.text()).match(/https:\/\/[^"'\s\\]*Icon-package_(\d{8})[^"'\s\\]*\.zip/);
    if (!url) die('No Icon-package zip link on the icons page; download it by hand and set AWS_ICONS_ZIP.');
    release = url[1];
    if (!fs.existsSync(path.join(CACHE, release))) {
      const z = await fetch(url[0]);
      if (!z.ok) die(`GET ${url[0]} returned ${z.status}`);
      fs.mkdirSync(CACHE, { recursive: true });
      zip = path.join(CACHE, `${release}.zip`);
      fs.writeFileSync(zip, Buffer.from(await z.arrayBuffer()));
    }
  }
  const dir = path.join(CACHE, release);
  if (zip) {
    fs.mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-q', '-o', zip, '*.svg', '-x', '__MACOSX/*', '-d', dir]);
  }
  fs.writeFileSync(CURRENT, release);
  return dir;
}

// Downloads the Kubernetes icons that are missing. A failure only warns: diagrams without workloads still work.
async function fetchK8sIcons(update) {
  fs.mkdirSync(K8S_DIR, { recursive: true });
  for (const kind of K8S_KINDS) {
    const file = path.join(K8S_DIR, `K8s_${kind}.svg`);
    if (fs.existsSync(file) && !update) continue;
    const res = await fetch(K8S_URL + `${kind}.svg`).catch(() => null);
    if (!res?.ok) { console.error(`Kubernetes icon "${kind}" not downloaded: allow raw.githubusercontent.com and run fetch again.`); continue; }
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
}

function load() {
  const dir = iconsDir();
  if (!dir || !fs.existsSync(dir)) die('No local icons. Run `node aws-icons.mjs fetch`, or set AWS_ICONS_DIR to an unzipped package.');
  const index = {};
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    if (!f.endsWith('.svg') || f.includes('__MACOSX')) continue;
    const key = path.basename(f, '.svg');
    // Service and category icons ship at 16/32/48/64: keep 48. Everything else has one size.
    if (/^Arch[_-]/.test(key) && !/_48$/.test(key)) continue;
    index[key] = f;
  }
  if (fs.existsSync(K8S_DIR))
    for (const f of fs.readdirSync(K8S_DIR)) if (f.endsWith('.svg')) index[path.basename(f, '.svg')] = path.relative(dir, path.join(K8S_DIR, f));
  return { dir, index };
}

// The points of an orthogonal path, M/L/H/V/Q absolute or relative: each Q's control point is the corner it rounds.
function pathPoints(d) {
  const pts = [];
  let x = 0, y = 0;
  for (const [, op, args] of (d || '').matchAll(/([MLHVQmlhvq])([^MLHVQmlhvq]*)/g)) {
    const v = args.trim().split(/[\s,]+/).filter(Boolean).map(Number), rel = op === op.toLowerCase();
    const o = op.toUpperCase();
    if (o === 'M' || o === 'L') { x = rel ? x + v[0] : v[0]; y = rel ? y + v[1] : v[1]; pts.push([x, y]); }
    else if (o === 'H') { x = rel ? x + v[0] : v[0]; pts.push([x, y]); }
    else if (o === 'V') { y = rel ? y + v[0] : v[0]; pts.push([x, y]); }
    else if (o === 'Q') { pts.push([rel ? x + v[0] : v[0], rel ? y + v[1] : v[1]]); x = rel ? x + v[2] : v[2]; y = rel ? y + v[3] : v[3]; }
  }
  return pts;
}

// Edges that pass through an icon they don't start or end at, or through a node's name or sublabel.
// Text width is estimated (0.6em a character), so a near miss within 2px is let through.
function crossings(src) {
  const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
  const boxes = [];
  for (const [tag] of src.matchAll(/<aws-icon\b[^>]*\/>/g)) {
    const [x, y, s] = ['x', 'y', 'size'].map((a) => Number(attr(tag, a)));
    boxes.push({ what: attr(tag, 'name'), icon: true, x0: x, y0: y, x1: x + s, y1: y + s });
  }
  for (const [, tag, text] of src.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const cls = attr(tag, 'class') || '';
    if (!/\b(name|sub)\b/.test(cls)) continue;
    const size = /\bname\b/.test(cls) ? 12 : 10, w = text.trim().length * size * 0.6, x = Number(attr(tag, 'x')), y = Number(attr(tag, 'y'));
    boxes.push({ what: `"${text.trim()}"`, x0: x - w / 2 + 2, y0: y - size * 0.8 + 2, x1: x + w / 2 - 2, y1: y + size * 0.2 - 2 });
  }
  const problems = [];
  for (const [tag] of src.matchAll(/<path\b[^>]*\bclass="[^"]*\bedge\b[^"]*"[^>]*\/>/g)) {
    const pts = pathPoints(attr(tag, 'd'));
    if (pts.length < 2) continue;
    const near = (b, [px, py]) => b.icon && px >= b.x0 - 12 && px <= b.x1 + 12 && py >= b.y0 - 12 && py <= b.y1 + 12;
    for (const b of boxes) {
      for (const [px, py] of [pts[0], pts.at(-1)])
        if (b.icon && px > b.x0 && px < b.x1 && py > b.y0 && py < b.y1) problems.push(`edge "${attr(tag, 'd')}" ends inside ${b.what}; stop 4px short of it`);
      if (near(b, pts[0]) || near(b, pts.at(-1))) continue;
      const hit = pts.slice(1).some(([bx, by], k) => {
        const [ax, ay] = pts[k];
        return Math.max(ax, bx) > b.x0 && Math.min(ax, bx) < b.x1 && Math.max(ay, by) > b.y0 && Math.min(ay, by) < b.y1;
      });
      if (hit) problems.push(`edge "${attr(tag, 'd')}" passes through ${b.what}`);
    }
  }
  return problems;
}

const search = (index, terms) =>
  Object.keys(index).filter((k) => terms.every((t) => k.toLowerCase().includes(t.toLowerCase()))).sort();

function embed(input, output) {
  const { dir, index } = load();
  const problems = [];
  let count = 0;
  const attr = (tag, name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
  const svg = fs.readFileSync(input, 'utf8').replace(/<aws-icon\b[^>]*\/>/g, (tag) => {
    const name = attr(tag, 'name');
    const [x, y, size] = ['x', 'y', 'size'].map((a) => Number(attr(tag, a)));
    if (!index[name]) {
      const hint = search(index, (name || '').replace(/^(Arch|Res)_|_48.*$/g, '').split(/[-_]/).slice(-1));
      problems.push(`unknown icon "${name}". Close: ${hint.slice(0, 6).join(', ') || 'none; use find'}`);
      return tag;
    }
    if (![x, y, size].every(Number.isFinite)) problems.push(`${name}: x, y and size are required`);
    if (x % 4 || y % 4) problems.push(`${name}: x=${x} y=${y} is off the 4px grid`);
    // 32 is a service icon in the corner of its group (an Amazon EKS cluster).
    if (name.startsWith('Arch_') && size < 40 && size !== 32) problems.push(`${name}: service icons render at 48 or 64, or at 32 as a group's corner icon`);
    count++;
    const data = fs.readFileSync(path.join(dir, index[name])).toString('base64');
    return `<image x="${x}" y="${y}" width="${size}" height="${size}" href="data:image/svg+xml;base64,${data}"/>`;
  });
  if (!/<svg[^>]*role="img"/.test(svg) || !/<title>/.test(svg) || !/<desc>/.test(svg))
    problems.push('root <svg> needs role="img", a <title> and a <desc>');
  if (/<image[^>]*transform=/.test(svg)) problems.push('icons must not carry a transform (no rotate, flip or skew)');
  if (/filter=|<filter|drop-shadow/.test(svg)) problems.push('no shadows or filters');
  problems.push(...crossings(fs.readFileSync(input, 'utf8')));
  if (problems.length) die(`embed failed:\n- ${problems.join('\n- ')}`);
  fs.writeFileSync(output, svg);
  console.log(`${output}: ${count} icons embedded, ${(svg.length / 1024).toFixed(1)} KB`);
}

async function png(input, output) {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
  catch { die('playwright is not installed; open the SVG in a browser instead'); }
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  if (input.endsWith('.html')) { // a built page, such as a Lede page: the whole page
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto(`file://${path.resolve(input)}`);
    await page.screenshot({ path: output, fullPage: true });
  } else {
    await page.setContent(`<body style="margin:0">${fs.readFileSync(input, 'utf8')}</body>`);
    await page.locator('svg').first().screenshot({ path: output });
  }
  await browser.close();
  console.log(output);
}

// The source SVG as a draw.io file: icons become image shapes holding the same untouched icon, each node's name and
// sublabel ride on its icon, edges are connectors bound to the icons at both ends, and everything else keeps its place.
function drawio(input, output) {
  const { dir, index } = load();
  const src = fs.readFileSync(input, 'utf8');
  const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const unesc = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const classes = {};
  for (const [, sel, body] of (src.match(/<style>([\s\S]*?)<\/style>/)?.[1] || '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const decl = Object.fromEntries(body.split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d[1]));
    for (const c of sel.split(',')) Object.assign((classes[c.trim().replace(/^\./, '')] ??= {}), decl);
  }
  // Inline attributes win over classes, as in SVG.
  const look = (a) => {
    const css = Object.assign({}, ...(a.class || '').split(/\s+/).map((c) => classes[c] || {}));
    for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'font-weight', 'text-anchor', 'marker-end', 'marker-start'])
      if (a[k] !== undefined) css[k] = a[k];
    return css;
  };
  const [, , W, H] = (attrs(src.match(/<svg\b[^>]*>/)[0]).viewBox || '0 0 960 640').split(/\s+/).map(Number);
  const items = [];
  const re = /<(aws-icon|rect|circle|text|path|line)\b([^>]*?)(\/>|>([\s\S]*?)<\/\1>)/g;
  const body = src.replace(/<defs>[\s\S]*?<\/defs>/, '');
  for (const m of body.matchAll(re)) items.push({ tag: m[1], a: attrs(m[2]), text: m[4] === undefined ? '' : unesc(m[4]).trim() });

  const icons = items.filter((i) => i.tag === 'aws-icon').map((i) => Object.assign(i, { x: +i.a.x, y: +i.a.y, s: +i.a.size }));
  const problems = icons.filter((i) => !index[i.a.name]).map((i) => `unknown icon "${i.a.name}"`);
  if (problems.length) die(`drawio failed:\n- ${problems.join('\n- ')}`);
  // A centred text whose baseline is within 40px under an icon, on its axis, is that node's label.
  for (const t of items.filter((i) => i.tag === 'text')) {
    const tx = +t.a.x, ty = +t.a.y;
    const owner = icons.find((i) => look(t.a)['text-anchor'] === 'middle' && Math.abs(i.x + i.s / 2 - tx) <= 2 && ty > i.y + i.s && ty <= i.y + i.s + 40);
    if (owner) { (owner.labels ??= []).push(t); t.owned = true; }
  }
  const hit = (x, y) => icons.find((i) => x >= i.x - 12 && x <= i.x + i.s + 12 && y >= i.y - 12 && y <= i.y + i.s + 12);
  const ids = new Map(icons.map((i, n) => [i, `icon-${n + 1}`]));
  const font = 'fontFamily=Helvetica;';
  const cells = [];
  const num = (v, d) => (v === undefined || v === 'none' ? d : parseFloat(v));
  const dash = (c) => (c['stroke-dasharray'] && c['stroke-dasharray'] !== 'none' ? `dashed=1;dashPattern=${c['stroke-dasharray'].replace(/,/g, ' ')};` : '');
  const geo = (x, y, w, h) => `<mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/>`;
  let n = 0;
  for (const it of items) {
    const c = look(it.a);
    if (it.tag === 'aws-icon') {
      const data = fs.readFileSync(path.join(dir, index[it.a.name])).toString('base64');
      const label = (it.labels || []).map((t) => {
        const l = look(t.a);
        return `<div style="font-size:${num(l['font-size'], 12)}px;font-weight:${l['font-weight'] || 400};color:${l.fill || '#232F3E'}">${esc(t.text)}</div>`;
      }).join('');
      cells.push(`<mxCell id="${ids.get(it)}" value="${esc(label)}" style="shape=image;image=data:image/svg+xml,${data};aspect=fixed;imageAspect=1;html=1;verticalLabelPosition=bottom;verticalAlign=top;labelPosition=center;align=center;spacingTop=2;whiteSpace=nowrap;${font}" vertex="1" parent="1">${geo(it.x, it.y, it.s, it.s)}</mxCell>`);
    } else if (it.tag === 'rect') {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => num(it.a[k], 0));
      const stroke = c.stroke && c.stroke !== 'none' ? c.stroke : null;
      if (!stroke && ((w >= W && h >= H) || /^#?f{3,6}$/i.test(c.fill || ''))) continue; // the paper and the masks under edge labels
      cells.push(`<mxCell id="shape-${++n}" value="" style="rounded=0;fillColor=${c.fill && c.fill !== 'none' ? c.fill : 'none'};strokeColor=${stroke || 'none'};strokeWidth=${num(c['stroke-width'], 1)};${dash(c)}html=1;" vertex="1" parent="1">${geo(x, y, w, h)}</mxCell>`);
    } else if (it.tag === 'circle') {
      const [cx, cy, r] = ['cx', 'cy', 'r'].map((k) => num(it.a[k], 0));
      cells.push(`<mxCell id="shape-${++n}" value="" style="ellipse;fillColor=${c.fill || '#000000'};strokeColor=${c.stroke || 'none'};html=1;" vertex="1" parent="1">${geo(cx - r, cy - r, 2 * r, 2 * r)}</mxCell>`);
    } else if (it.tag === 'text' && !it.owned) {
      const size = num(c['font-size'], 12), anchor = c['text-anchor'] || 'start';
      const w = Math.ceil(it.text.length * size * 0.62) + 4, h = Math.ceil(size * 1.4);
      const x = +it.a.x - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0), y = +it.a.y - size * 1.05;
      const align = { start: 'left', middle: 'center', end: 'right' }[anchor];
      cells.push(`<mxCell id="text-${++n}" value="${esc(it.text)}" style="text;html=1;align=${align};verticalAlign=middle;spacing=0;whiteSpace=nowrap;fontSize=${size};fontStyle=${num(c['font-weight'], 400) >= 600 ? 1 : 0};fontColor=${c.fill || '#232F3E'};${font}" vertex="1" parent="1">${geo(Math.round(x), Math.round(y), w, h)}</mxCell>`);
    } else if (it.tag === 'path' || it.tag === 'line') {
      const pts = it.tag === 'line' ? [[+it.a.x1, +it.a.y1], [+it.a.x2, +it.a.y2]] : pathPoints(it.a.d);
      if (pts.length < 2) continue;
      const [first, last] = [pts[0], pts.at(-1)];
      // Keep only the points where the line turns.
      const corners = pts.slice(1, -1).filter(([px, py], k) => {
        const [[ax, ay], [bx, by]] = [pts[k], pts[k + 2]];
        return (px - ax) * (by - py) !== (py - ay) * (bx - px);
      });
      const from = hit(...first), to = hit(...last);
      const end = (i, [px, py], side) => i ? `${side}X=${Math.min(1, Math.max(0, (px - i.x) / i.s)).toFixed(3)};${side}Y=${Math.min(1, Math.max(0, (py - i.y) / i.s)).toFixed(3)};${side}Perimeter=0;` : '';
      const arrow = (m) => (m && m !== 'none' ? 'open' : 'none');
      const style = `edgeStyle=orthogonalEdgeStyle;rounded=1;arcSize=16;html=1;endArrow=${arrow(c['marker-end'])};startArrow=${arrow(c['marker-start'])};endSize=6;startSize=6;strokeColor=${c.stroke || '#232F3E'};strokeWidth=${num(c['stroke-width'], 1)};${dash(c)}${end(from, first, 'exit')}${end(to, last, 'entry')}`;
      const pointsXml = corners.map(([px, py]) => `<mxPoint x="${px}" y="${py}"/>`).join('');
      cells.push(`<mxCell id="edge-${++n}" value="" style="${style}" edge="1" parent="1"${from ? ` source="${ids.get(from)}"` : ''}${to ? ` target="${ids.get(to)}"` : ''}><mxGeometry relative="1" as="geometry">` +
        `${from ? '' : `<mxPoint x="${first[0]}" y="${first[1]}" as="sourcePoint"/>`}${to ? '' : `<mxPoint x="${last[0]}" y="${last[1]}" as="targetPoint"/>`}` +
        `${pointsXml ? `<Array as="points">${pointsXml}</Array>` : ''}</mxGeometry></mxCell>`);
    }
  }
  const title = esc(unesc(src.match(/<title>([\s\S]*?)<\/title>/)?.[1] || 'Diagram'));
  const xml = `<mxfile host="aws-icons.mjs">\n  <diagram name="${title}" id="diagram-1">\n    <mxGraphModel dx="${W}" dy="${H}" grid="0" gridSize="4" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${W}" pageHeight="${H}" math="0" shadow="0">\n      <root>\n        <mxCell id="0"/>\n        <mxCell id="1" parent="0"/>\n` +
    cells.map((c) => `        ${c}\n`).join('') + '      </root>\n    </mxGraphModel>\n  </diagram>\n</mxfile>\n';
  fs.writeFileSync(output, xml);
  const bound = cells.filter((c) => / source="icon-\d+" target="icon-\d+"/.test(c)).length;
  console.log(`${output}: ${icons.length} icons, ${bound} connectors between icons, ${(xml.length / 1024).toFixed(1)} KB`);
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'fetch') { const dir = await fetchIcons(args.includes('--update')); await fetchK8sIcons(args.includes('--update')); console.log(dir); }
else if (cmd === 'find') console.log(search(load().index, args).join('\n') || 'no match');
else if (cmd === 'embed' && args.length === 2) embed(...args);
else if (cmd === 'png' && args.length === 2) await png(...args);
else if (cmd === 'drawio' && args.length === 2) drawio(...args);
else die('usage: aws-icons.mjs fetch [--update] | find <term>... | embed <in.svg> <out.svg> | png <in.svg|page.html> <out.png> | drawio <in.src.svg> <out.drawio>');
