// Run with node tools/test-tablet.cjs. No WebView, account or network required.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const events = {}, TV = {};
const win = { TV, addEventListener(key, fn) { events[key] = fn; } };
if (process.argv[2]) {
    const core = win.aplInput = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2]))).exports;
    core.set_tabs(8, 0, 0);
    assert.equal(core.shell_key(39, 1), 2);
    assert.equal(core.selected_tab(), 1);
    assert.equal(core.tab_at(6, 1, 1, 1), 8);
    assert.equal(core.tab_at(7, 1, 1, 1), 6);
    core.set_tabs(8, 0, 1);
    assert.equal(core.shell_key(13, 1), 9);
}
const doc = { body: { contains: node => !node.detached } };
class MouseEvent { constructor(type, opts) { Object.assign(this, opts); this.type = type; } }
const context = { window:win, document:doc, MouseEvent, setTimeout, clearTimeout };
const read = name => fs.readFileSync(path.join(__dirname,"../app/js/"+name+".js"),"utf8");
vm.runInNewContext(read("nav"), context);
TV.lift = () => {};
function node(parentNode) {
    return { parentNode, classList:{add(){},remove(){}},
        closest(sel){ return sel === ".view.is-on" ? this : null; },
        dispatchEvent(e) { e.target = this; events.click(e); }
    };
}
const shell = { key:code => presses.push(code) }, presses = [];
TV.shell = { screen:shell, current:()=>"home", focusOn:()=>"view" };
TV.pushNav(shell);
let chosen = [], cards = [node(), node()], rows = [{ cards, focus:i=>chosen.push(i) }];
TV.views = { home:{tap(e) { if (TV.tapRows(rows,e,()=>{})) TV.tapOK(this,e); },
    ok(){chosen.push("ok");},longOk(){chosen.push("hold");}} };
const nested = node(cards[1]);
function start(target) { events.touchstart({target,touches:[{clientX:200,clientY:40}]}); }
function end(x=200) { events.touchend({cancelable:true,preventDefault(){},changedTouches:[{clientX:x,clientY:40}]}); }
start(nested); end();
assert.deepEqual(chosen,[1,"ok"]);
let blocked=false;
events.click({target:nested,isTrusted:true,preventDefault(){blocked=true;},stopImmediatePropagation(){}});
assert.ok(blocked); assert.equal(chosen.length,2);
start(nested); end(60); assert.deepEqual(presses,[39]); assert.equal(chosen.length,2);
start(nested); events.touchcancel(); end(); assert.equal(chosen.length,2);
const modal = new TV.Nav({onSelect:i=>chosen.push("modal"+i)});
modal.setTiles([node(),node()]);
start(nested); TV.pushNav(modal); end(); assert.equal(chosen.length,2);
start(node(modal.tiles[1])); end(); assert.equal(chosen.pop(),"modal1");
start(nested); end(); assert.equal(chosen.length,2);
TV.popNav(modal);
nested.detached = true; start(nested); end(); assert.equal(chosen.length,2);
const list = {cards:{}}, item = node();
item._aplList = list; item._aplIndex = 42; list.cards[42] = item;
assert.equal(TV.hit(list.cards,node(item)),42);
list.cards[42] = node(); assert.equal(TV.hit(list.cards,item),-1);
console.log("Tablet routing passed");

// Exercise the real Home module with no sources, as on a clean install.
let controls = [], calls = [];
const noop = ()=>{};
function element(tag, cls) {
    const n = node(null);
    n.style = {}; n.classList.toggle = noop;
    n.appendChild = child => { child.parentNode = n; };
    if (/^btn/.test(cls)) controls.push(n);
    return n;
}
doc.body.classList = {toggle:noop,remove:noop};
Object.assign(TV, {el:element,debounce:f=>f, $:()=>element("div","root"), bg:noop, icon:()=>"", esc:s=>s,t:s=>s,
    setup:{phone:()=>calls.push("phone"),remote:()=>calls.push("remote"),media:()=>calls.push("media")},
    data:{catalog:()=>null,sources:()=>[],onChange:noop},epg:{onUpdate:noop}});
vm.runInNewContext(read("home"),context);
TV.views.home.show(); TV.views.home.enter();
assert.equal(controls.length,3);
for (const btn of controls){start(node(btn));end();}
assert.deepEqual(calls,["phone","remote","media"]);
console.log("All three Home setup actions passed");

// Mount the actual app shell. Keep startup offline and use in-memory tab nodes.
const tabs = [];
Object.assign(context,{clearInterval:noop,setInterval:noop,setTimeout:noop});
Object.assign(doc,{readyState:"loading",addEventListener:noop,querySelectorAll:()=>[]});
Object.assign(TV,{pref:()=>true,setPref:noop,registerKeys:noop,heap:noop,log:noop,player:{},meta:{clearQueue:noop},
    sound:{tick:noop,edge:noop},el:(tag,cls)=>{
        const el = element(tag,cls);
        if(cls==="tab"){tabs.push(el);el.addEventListener=(event,fn)=>{el[event]=fn;};}
        return el;
    }});
TV.data.start=()=>({then:noop});
TV.views.settings={show:noop,hide:noop,enter:noop,blur:noop};
doc.readyState="complete";
vm.runInNewContext(read("app"),context);
assert.equal(tabs.length,8);
tabs[0].click();
assert.equal(TV.shell.current(),"home");
tabs[7].click();
assert.equal(TV.shell.current(),"settings");
TV.shell.screen.key(10009);
assert.equal(TV.shell.focusOn(),"tabs");
TV.shell.screen.key(10009);
assert.equal(TV.shell.current(),"home");
console.log("Real tab click and Back handlers passed");
