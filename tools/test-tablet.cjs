// Run with node tools/test-tablet.cjs. No WebView, account or network required.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const events = {}, TV = {};
const win = { TV, addEventListener(key, fn) { events[key] = fn; } };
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
