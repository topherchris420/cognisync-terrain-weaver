// Runs on the existing Node runtime, no browser or npm packages required.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (p) => readFileSync(p, "utf8");
const preview = read("public/open-cities/preview.js");
const html = read("public/open-cities/index.html");
const map = read("public/open-cities/map.html");
const fixture = JSON.parse(read("public/open-cities/places.json"));
const queens = JSON.parse(read("public/data/demos/flushing-parking-field.json")).data.site;
const widget = () => ({ attrs: {}, handlers: {}, setAttribute(k,v){this.attrs[k]=v}, addEventListener(k,v){this.handlers[k]=v}, remove(){this.removed=true} });
function shell(protocol="https:"){
  const toggle=widget(), viewer=widget(), placeholder=widget(), anchor={dataset:{app:"/brief?find=88%20Madison"},href:"/brief?find=88%20Madison"};
  viewer.children=[]; viewer.appendChild=function(x){this.children.push(x)};
  const document={getElementById:(key)=>({toggle,viewer,placeholder})[key],querySelectorAll:()=>[anchor],createElement:(tag)=>({...widget(),tag})};
  vm.runInNewContext(preview,{document,location:{protocol}});
  return {toggle,viewer,placeholder,anchor};
}
test("private until opted in, fixed sandboxed frame, close and reopen",()=>{
  const x=shell(); assert.equal(x.viewer.children.length,0);
  x.toggle.handlers.click(); let f=x.viewer.children[0]; assert.equal(f.tag,"iframe"); assert.equal(f.attrs.sandbox,"allow-scripts"); assert.equal(f.referrerPolicy,"no-referrer"); assert.equal(f.src,"./map.html"); assert.equal(x.toggle.attrs["aria-expanded"],"true"); assert.equal(x.placeholder.hidden,true);
  x.toggle.handlers.click(); assert.equal(f.removed,true); assert.equal(x.placeholder.hidden,false); assert.equal(x.toggle.attrs["aria-expanded"],"false");
  x.toggle.handlers.click(); assert.equal(x.viewer.children.length,2); assert.notEqual(x.viewer.children[1],f);
});
test("file mode links safely to existing public app, deployed mode relative",()=>{
  assert.equal(shell("file:").anchor.href,"https://phaseroot.vercel.app/brief?find=88%20Madison");
  assert.equal(shell().anchor.href,"/brief?find=88%20Madison");
});
test("published reach excludes Queens and includes entire Manhattan ring",()=>{
  const [lat,lon]=fixture.city.center;
  const reach=(p)=>Math.max(Math.abs(p[1]-lat),Math.abs(p[0]-lon)*Math.cos(lat*Math.PI/180))*111320;
  assert.ok(reach(queens.centroid)>fixture.city.reachM);
  assert.ok(fixture.ring.every((p)=>reach(p)<fixture.city.reachM));
  assert.deepEqual(fixture.queens.center,queens.centroid);
  assert.deepEqual(fixture.ring[0],fixture.ring.at(-1));
  assert.match(map,new RegExp(JSON.stringify(fixture.center.toReversed()).replaceAll(",",", ").replace(/[.*+?^${}()|[\]\\]/g,"\\$&")));
});
test("the UI does not claim Manhattan measurements or availability of Queens 3D",()=>{
  assert.match(html,/Outside current 3D extent/); assert.match(html,/Not a validated field brief/);
  assert.match(html,/no joint endorsement implied/i); assert.match(html,/OpenStreetMap contributors/);
  assert.match(html,/pre-feasibility/i); assert.match(html,/aria-expanded="false"/);
  assert.doesNotMatch(html,/<iframe/);
});
test("frame rejects top-level and non-opaque contexts before importing remote code",()=>{
  const body=map.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  assert.ok(body.indexOf('window.parent === window || window.origin !== "null"')<body.indexOf('await import("https://opencities.dev/opencities.js")'));
  assert.match(map,/default-src 'none'/);
  assert.doesNotMatch(preview,/postMessage\s*\(/);
  assert.doesNotMatch(preview,/localStorage|sessionStorage|navigator\.geolocation/);
});
test("third-party map callbacks use fixed public Manhattan coordinates, not private positions", async()=>{
  const callbacks={}; let target,loads=0,cleaned=0;
  const buttons=["lot","turn","zoom","reset"].map(id=>({...widget(),id,disabled:true}));
  const status=widget(),window={origin:"null",parent:{},addEventListener(k,v){callbacks[k]=v}};
  const city={goTo(at){target=Array.from(at)},turn(){},zoom(){},reset(){}};
  const code=map.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
    .replace('await import("https://opencities.dev/opencities.js")','await load()');
  const run=()=>vm.runInNewContext("(async()=>{"+code+"})()",{document:{querySelector:()=>status,querySelectorAll:()=>buttons},window,setTimeout:()=>42,clearTimeout:()=>{},Promise,load:async()=>{loads++;return {mountCity:(selector,opt)=>{callbacks.ready=opt.onReady;callbacks.error=opt.onError;return ()=>cleaned++}}}});
  await run(); assert.equal(loads,1); assert.ok(buttons.every(x=>x.disabled));
  callbacks.ready(city); assert.ok(buttons.every(x=>!x.disabled)); buttons[0].handlers.click();
  assert.deepEqual(target,fixture.center.toReversed()); callbacks.pagehide(); assert.equal(cleaned,1);
  window.parent=window; await run(); assert.equal(loads,1); assert.match(status.textContent,/sandboxed/);
  window.parent={};window.origin="https://example.invalid"; await run(); assert.equal(loads,1);
});
test("onError or timeout keeps controls disabled and exposes fallback; late callbacks are ignored",async()=>{
  const buttons=["lot","turn","zoom","reset"].map(id=>({...widget(),id,disabled:true}));
  const status=widget(),window={origin:"null",parent:{},addEventListener(){}};
  let opts, timed, cleaned=0;
  const code=map.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace('await import("https://opencities.dev/opencities.js")','await load()');
  for(const mode of ["error","timeout"]){
    await vm.runInNewContext("(async()=>{"+code+"})()",{document:{querySelector:()=>status,querySelectorAll:()=>buttons},window,setTimeout:(f)=>{timed=f;return 42},clearTimeout:()=>{},Promise,load:async()=>({mountCity:(selector,opt)=>{opts=opt;return ()=>cleaned++}})});
    if(mode==="error")opts.onError(new Error("synthetic error")); else timed();
    assert.match(status.textContent,/could not load/); assert.ok(buttons.every(x=>x.disabled));
    opts.onReady({}); assert.ok(buttons.every(x=>x.disabled));
  }
  assert.equal(cleaned,2);
});

test("New York and Washington hand off without replacing the user's lot or starting a geocoder", () => {
  assert.match(html, /href="\/brief\?site=madison"/);
  assert.doesNotMatch(html, /\/brief\?(find|outline)=/);
  assert.match(html, /href="\/demos\/parking-lot\/brief"/);
  assert.match(html, /href="\/city"/);
  assert.match(read("src/pages/CityPage.tsx"), /href="\/open-cities\/index.html"/);
  const app = read("src/pages/SiteBriefPage.tsx");
  assert.ok(app.includes("const MADISON: LngLat = [" + fixture.center.join(", ") + "]"));
  assert.match(html, /opendatacommons.org\/licenses\/odbl\/1.0/);
});

test("only the reviewed frame controller and the viewer module paths are allowed to run", async () => {
  const { createHash } = await import("node:crypto");
  const body = map.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replaceAll("\r\n", "\n");
  const hash = createHash("sha256").update(body).digest("base64");
  assert.ok(map.includes("script-src 'sha256-" + hash + "' https://opencities.dev/opencities.js https://opencities.dev/viewer/;"));
  assert.doesNotMatch(map, /unsafe-eval|allow-same-origin/);
});

test("return frames the lot, lighting toggles, missing tiles recover and shutdown ignores late events", async () => {
  const buttons = ["lot", "turn", "zoom", "light", "reset"].map(id => ({ ...widget(), id }));
  let options, dispose, cleaned = 0;
  const window = { parent: {}, origin: "null", addEventListener(type, handler) { if (type === "pagehide") dispose = handler; } };
  const status = widget();
  const load = async () => ({
    mountCity(selector, config) { options = config; return () => cleaned++; },
  });
  const code = map.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
    .replace('await import("https://opencities.dev/opencities.js")', 'await load()');
  await vm.runInNewContext("(async()=>{" + code + "})()", {
    document: { querySelector: () => status, querySelectorAll: () => buttons },
    window, load, setTimeout: () => 42, clearTimeout() {},
  });
  const times = [];
  let target, distance;
  options.onReady({ goTo(at, d) { target = [...at]; distance = d; }, time(t) { times.push(t); } });
  options.onPick({ type: "building", at: [40.711, -73.995] });
  assert.match(status.textContent, /40.71100, -73.99500/);
  options.onTileError(true);
  assert.match(status.textContent, /missing/);
  await buttons[0].handlers.click();
  assert.deepEqual(target, fixture.center.toReversed());
  assert.ok(distance < options.camera.distance && distance > 0);
  assert.match(status.textContent, /missing/);
  options.onTileError(false);
  assert.doesNotMatch(status.textContent, /missing/);
  await buttons[3].handlers.click();
  assert.equal(buttons[3].textContent, "Day");
  await buttons[3].handlers.click();
  assert.deepEqual(times, ["night", "noon"]);
  options.onError();
  assert.ok(buttons.every(b => b.disabled));
  dispose();
  options.onTileError(false);
  options.onReady({});
  assert.equal(cleaned, 1);
  assert.match(status.textContent, /could not load/);
});
