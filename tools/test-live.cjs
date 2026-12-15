// Offline integration checks of real Live TV DOM and the Sports adapter.
const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
const vm = require("node:vm"), assert = require("node:assert/strict");
const app = name => fs.readFileSync(path.join(__dirname,"../app",name),"utf8");
const noop = ()=>{}, TV = {load:(k,v)=>v, pref:noop, smart:{}, data:{onChange:noop}, epg:{onUpdate:noop}, debounce:f=>f, t:s=>s, hhmm:String};
const window = {TV, navigator:{language:"en-GB"}, addEventListener:noop};
const source = app("js/sports.js").replace("    TV.views.sports = view;", "    TV.check = {readDart,dartLeague,dartProgramme,dartSessions,summaryOf,follows,sportOf,statusOf};");
vm.runInNewContext(source,{window,document:{},setInterval:noop,setTimeout:noop,clearTimeout:noop,console});
const api=TV.check;
const event = {id:123, tournament:{name:"PDC World Championship 26/27"}, startTimestamp:1797342300,
    status:{type:"inprogress"},homeTeam:{name:"Player A",id:1},awayTeam:{name:"Player B",id:2},
    homeScore:{current:2,period1:3},awayScore:{current:1,period1:2}};
const m=api.readDart(event);
assert.equal(m.lkey,"darts/world"); assert.equal(m.home.score,"2");
assert.equal(api.statusOf(m).live,true); assert.equal(m.dartStats[0].av,2);
assert.equal(api.readDart({...event,status:{type:"finished"}}).state,"post");
assert.equal(api.readDart({...event,status:{type:"notstarted"}}).state,"pre");
assert.equal(api.readDart(null),null);
assert.equal(api.dartLeague("Premier League Darts")[0],"premier");
assert.equal(api.dartLeague("Women's World Matchplay")[0],"women");
assert.ok(api.dartProgramme("Live PDC World Darts Championship"));
assert.ok(!api.dartProgramme("World Darts Championship Highlights"));
assert.ok(!api.dartProgramme("Premier League Football"));
TV.pref=()=>({sports:["darts"],leagues:["darts/world"],types:{men:1},teams:[]});
const sport=api.sportOf("darts");
assert.ok(api.follows(sport,m.league)); assert.ok(!api.follows(sport,api.dartLeague("UK Open")));
TV.data.catalog=()=>({live:{chans:[]}});
TV.epg.scanSlices=(ch,test,cb)=>cb([{progs:[[m.start-10,m.start+10000,"PDC World Darts Championship"]]}]);
Promise.all([api.dartSessions(0,Infinity,[]),api.dartSessions(0,Infinity,[m]),api.summaryOf(m)]).then(([a,b,c])=>{
    assert.equal(a.length,1);assert.ok(a[0].noScore);assert.equal(b.length,1);assert.equal(b[0].id,m.id);assert.equal(c.stats.length,1);
    console.log("Darts scores, sessions, filters and programme matches passed");
}).catch(e=>{console.error(e);process.exitCode=1;});
if(process.platform==="linux" && process.env.GITHUB_ACTIONS) {
    const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"live-test-"));
    const html = `<!DOCTYPE html><style>${app("css/tv.css")}\n${app("css/tv2.css")}</style>
    <body><div class="views"><section class="view is-on" id="v-live"></section></div>
    <script>
    window.requestAnimationFrame=fn=>setTimeout(fn,0);\n    const nop=()=>{}, shell={screen:{},focusOn:()=>"view"};
    const cats=Array.from({length:300},(_,i)=>({id:"c"+i,name:"Category "+i,count:3000}));
    const items=Array.from({length:3000},(_,i)=>({id:"id"+i,name:"Channel "+i,num:i+1}));
    const prefs={};
    window.TV={shell,topNav:()=>shell.screen,$:id=>document.getElementById(id),t:s=>s,esc:String,icon:()=>"",
        el:(tag,cls,html)=>{const n=document.createElement(tag);n.className=cls;n.innerHTML=html||"";return n;},
        data:{catalog:()=>({live:{cats}}),favIds:()=>[],chanGroups:()=>[],channelsIn:()=>items,isFav:()=>false},
        load:(k,v)=>v,pref:k=>prefs[k],setPref:(k,v)=>prefs[k]=v,logoBox:nop,uncalm:nop,
        epg:{now:nop,range:()=>[],progress:()=>0,onUpdate:nop,ensure:nop}};
    </script><script>${app("js/live.js")}</script><script>
    try {
        TV.views.live.show(); TV.views.live.enter();
        const list=document.querySelector(".lv__chipstrip"), grid=document.querySelector(".lv__cards");
        if(list.scrollHeight<=list.clientHeight || grid.scrollHeight<=grid.clientHeight) throw Error("not scrollable");
        list.scrollTop=list.scrollHeight;
        if(list.scrollTop<=0 || prefs.liveCat!=="c0") throw Error("category scroll");
        list.lastElementChild.click();
        if(prefs.liveCat!=="c299") throw Error("last category");
        const before=list.scrollTop;
        grid.scrollTop=grid.scrollHeight;grid.dispatchEvent(new Event("scroll"));
        requestAnimationFrame(()=>{
            const ok=grid.querySelector('[data-live-item="2999"]') && grid.querySelectorAll(".lcard").length<50 && list.scrollTop===before;
            document.body.textContent=ok?"GRID_PASS":"GRID_FAIL";
        });
    }catch(e){document.body.textContent=String(e);}
    </script>`;
    const file=path.join(dir,"live.html");fs.writeFileSync(file,html);
    const run=cp.spawnSync("google-chrome",["--headless","--disable-gpu","--disable-background-networking","--user-data-dir="+dir,"--window-size=1920,1344","--virtual-time-budget=2200","--dump-dom","file://"+file],{encoding:"utf8",timeout:30000,maxBuffer:4000000});
    if(!run.stdout || !run.stdout.includes(">GRID_PASS</body>")) throw Error((run.stdout||run.stderr||String(run.error)).slice(-360));
    console.log("Live TV scroll passed with 300 categories and 3000 channels");
}
