// The helper's embed lint and draw.io export, run against stand-in icons drawn here: the real set never enters the repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const helper = new URL('../skills/aws-architecture-diagram/scripts/aws-icons.mjs', import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aws-drawio-'));
const icons = path.join(tmp, 'icons');
fs.mkdirSync(icons);
const standIn = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${fill}"/></svg>`;
for (const [name, fill] of [['Arch_AWS-Lambda_48', '#ED7100'], ['Arch_Amazon-DynamoDB_48', '#C925D1'], ['Region_32', '#00A4A6']])
  fs.writeFileSync(path.join(icons, `${name}.svg`), standIn(fill));

const source = `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 960 640" width="960" height="640">
  <title>Test &amp; diagram</title>
  <desc>Lambda writes to DynamoDB.</desc>
  <defs>
    <marker id="arrow"><path d="M1 1 L7 4 L1 7"/></marker>
    <style>
      .name { font-size: 12px; font-weight: 600; fill: #232F3E; text-anchor: middle; }
      .sub, .elabel { font-size: 10px; fill: #5F6B7A; text-anchor: middle; }
      .group { font-size: 12px; fill: #232F3E; }
      .edge { fill: none; stroke: #232F3E; stroke-width: 1.2; marker-end: url(#arrow); }
      .async { stroke-dasharray: 5 4; }
    </style>
  </defs>
  <rect width="960" height="640" fill="#FFFFFF"/>
  <rect x="504" y="136" width="384" height="408" fill="none" stroke="#00A4A6" stroke-dasharray="3 3"/>
  <aws-icon name="Region_32" x="504" y="136" size="32"/>
  <text class="group" x="544" y="156">us-west-2</text>
  <path class="edge" d="M628 344 H664 Q672 344 672 352 V448 Q672 456 680 456 H716"/>
  <path class="edge async" d="M40 612 H72"/>
  <rect x="650" y="430" width="44" height="12" fill="#FFFFFF"/>
  <text class="elabel" x="672" y="440">writes</text>
  <aws-icon name="Arch_AWS-Lambda_48" x="576" y="320" size="48"/>
  <text class="name" x="600" y="388">AWS Lambda</text>
  <text class="sub" x="600" y="402">collector</text>
  <aws-icon name="Arch_Amazon-DynamoDB_48" x="720" y="432" size="48"/>
  <text class="name" x="744" y="500">Amazon DynamoDB</text>
</svg>`;
const src = path.join(tmp, 'diagram.src.svg');
fs.writeFileSync(src, source);
const helperRun = (cmd, input, output) => spawnSync('node', [helper, cmd, input, output], { env: { ...process.env, AWS_ICONS_DIR: icons }, encoding: 'utf8' });
const run = (input, output) => helperRun('drawio', input, output);

const out = path.join(tmp, 'diagram.drawio');
const result = run(src, out);
const xml = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
const cell = (id) => xml.match(new RegExp(`<mxCell id="${id}"[^>]*>`))?.[0] || '';

test('drawio writes one page with the root cells and the canvas size', () => {
  assert.equal(result.status, 0, result.stderr);
  assert.match(xml, /^<mxfile [^>]*>\n {2}<diagram name="Test &amp; diagram"/);
  assert.match(xml, /pageWidth="960" pageHeight="640"/);
  assert.match(xml, /<mxCell id="0"\/>\n\s*<mxCell id="1" parent="0"\/>/);
  // The XML parses in the sense draw.io needs: every opened mxCell is closed.
  assert.equal((xml.match(/<mxCell\b/g) || []).length, (xml.match(/<mxCell\b[^>]*\/>|<\/mxCell>/g) || []).length);
});

test('each icon is the untouched file, scaled only', () => {
  const lambda = Buffer.from(standIn('#ED7100')).toString('base64');
  assert.ok(xml.includes(`image=data:image/svg+xml,${lambda};`));
  assert.match(xml, /<mxGeometry x="576" y="320" width="48" height="48" as="geometry"\/>/);
  assert.equal((xml.match(/shape=image;/g) || []).length, 3);
  assert.ok(!/rotation=|flipH|flipV/.test(xml));
});

test("a node's name and sublabel ride on its icon", () => {
  const lambda = cell('icon-2');
  assert.match(lambda, /value="[^"]*AWS Lambda[^"]*collector[^"]*"/);
  assert.match(lambda, /verticalLabelPosition=bottom/);
  assert.ok(!/value="AWS Lambda"/.test(xml), 'no loose copy of the name');
});

test('an edge is a connector bound to the icons at both ends, through its corners', () => {
  const edge = xml.match(/<mxCell id="edge-\d+"[^>]*source="icon-2" target="icon-3"[^>]*>[\s\S]*?<\/mxCell>/)?.[0];
  assert.ok(edge, 'edge from Lambda to DynamoDB');
  assert.match(edge, /endArrow=open;/);
  assert.match(edge, /<mxPoint x="672" y="344"\/><mxPoint x="672" y="456"\/>/);
});

test('a free line keeps its points and its dash; the paper and label masks are dropped', () => {
  assert.match(xml, /dashed=1;dashPattern=5 4;[\s\S]*?<mxPoint x="40" y="612" as="sourcePoint"\/><mxPoint x="72" y="612" as="targetPoint"\/>/);
  assert.match(xml, /strokeColor=#00A4A6;strokeWidth=1;dashed=1;dashPattern=3 3;/);
  assert.equal((xml.match(/rounded=0;/g) || []).length, 1);
  assert.match(xml, /value="writes"/);
  assert.match(xml, /value="us-west-2" style="text;[^"]*align=left;/);
});

test('an unknown icon fails and names it', () => {
  const bad = path.join(tmp, 'bad.src.svg');
  fs.writeFileSync(bad, source.replace('Arch_AWS-Lambda_48', 'Arch_AWS-Lamda_48'));
  const r = run(bad, path.join(tmp, 'bad.drawio'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown icon "Arch_AWS-Lamda_48"/);
});

test('embed passes a clean diagram', () => {
  const r = helperRun('embed', src, path.join(tmp, 'diagram.svg'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /3 icons embedded/);
  assert.ok(!r.stderr);
});

test('embed fails an edge through an icon it does not end at, or through a node label', () => {
  const bad = path.join(tmp, 'cross.src.svg');
  // A path from the left edge of the canvas straight through Lambda's icon to DynamoDB's row, and one through its name.
  fs.writeFileSync(bad, source.replace('<path class="edge async"', '<path class="edge" d="M500 344 H572"/>\n  <path class="edge" d="M560 384 H700"/>\n  <path class="edge async"'));
  const r = helperRun('embed', bad, path.join(tmp, 'cross.svg'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /edge "M560 384 H700" passes through "AWS Lambda"/);
  assert.ok(!/M500 344 H572/.test(r.stderr), 'an edge that ends at an icon is fine');
});

test('embed fails an edge that starts inside its own icon', () => {
  const bad = path.join(tmp, 'inside.src.svg');
  fs.writeFileSync(bad, source.replace('d="M628 344 H664', 'd="M600 344 H664'));
  const r = helperRun('embed', bad, path.join(tmp, 'inside.svg'));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /ends inside Arch_AWS-Lambda_48/);
});

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));


test('embed finds the Kubernetes icons beside the AWS set and takes a service icon at 32 as a group corner', () => {
  const cache = path.join(tmp, 'cache');
  fs.mkdirSync(path.join(cache, 'aws-architecture-icons', 'k8s'), { recursive: true });
  fs.writeFileSync(path.join(cache, 'aws-architecture-icons', 'k8s', 'K8s_deploy.svg'), standIn('#326CE5'));
  const k8sSrc = path.join(tmp, 'k8s.src.svg');
  fs.writeFileSync(k8sSrc, `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 960 640"><title>t</title><desc>d</desc>
  <aws-icon name="Arch_AWS-Lambda_48" x="504" y="136" size="32"/>
  <aws-icon name="K8s_deploy" x="576" y="320" size="48"/></svg>`);
  const r = spawnSync('node', [helper, 'embed', k8sSrc, path.join(tmp, 'k8s.svg')], { env: { ...process.env, AWS_ICONS_DIR: icons, XDG_CACHE_HOME: cache }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /2 icons embedded/);
});
