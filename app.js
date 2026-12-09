/* SETTINGS: paste your two Google Sheet links between the quotes (see the setup steps). */
var GAMES_CSV="https://docs.google.com/spreadsheets/d/e/2PACX-1vQfEcKzSYoKwQmiYZIDSw1YrvutPcr3DywwWhSuT3bhpi2dVzlSn90lNTLaMoIDb0QTPQROBUQIMmT-/pub?gid=1675859716&single=true&output=csv";
var PLAYS_CSV="https://docs.google.com/spreadsheets/d/e/2PACX-1vQfEcKzSYoKwQmiYZIDSw1YrvutPcr3DywwWhSuT3bhpi2dVzlSn90lNTLaMoIDb0QTPQROBUQIMmT-/pub?gid=167276962&single=true&output=csv";
var KEY="boydex-sheet-v5";
var players=[],games=[],upcoming=[],byes=[],rows=[],showFns={};
var loading=true,failed=false,cachedAt=0,shown=null;
function emptyMsg(def){return loading?"Loading…":failed?"Couldn’t load results.":def}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function datePassed(t){var m=/(\d{1,2})\s+([A-Za-z]{3})/.exec(t||"");if(!m)return false;
var mo="jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(m[2].toLowerCase());if(mo<0)return false;
var now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),best=null,y=/\b(20\d\d)\b/.exec(t);
if(y)best=new Date(+y[1],mo,+m[1]);else{for(var k=-1;k<=1;k++){var c=new Date(now.getFullYear()+k,mo,+m[1]);if(best===null||Math.abs(c-today)<Math.abs(best-today))best=c}}
return best<today}
function parseCSV(t){var rows=[],r=[],f="",q=false,i=0,c;
t=t.replace(/^\uFEFF/,"");
for(;i<t.length;i++){c=t[i];
if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
else if(c==='"')q=true;
else if(c===","){r.push(f);f=""}
else if(c==="\n"||c==="\r"){if(c==="\r"&&t[i+1]==="\n")i++;r.push(f);f="";rows.push(r);r=[]}
else f+=c}
if(f!==""||r.length){r.push(f);rows.push(r)}
return rows}
function objs(rows){if(!rows.length)return [];var h=rows[0].map(function(x){return x.trim().toLowerCase()});
return rows.slice(1).map(function(r){var o={};h.forEach(function(k,i){o[k]=(r[i]||"").trim()});return o}).filter(function(o){return Object.keys(o).some(function(k){return o[k]})})}
/* "Round 1", "round  1", "Rd 1", "R01" etc. all become "round 1" so the two sheets always match */
function normRound(s){return String(s||"").replace(/[\u00a0\s]+/g," ").trim().toLowerCase().replace(/^(round|rnd|rd|r)\.?\s*0*(\d+)\b/,"round $2")}
function buildData(gRows,pRows){
var G=objs(gRows),P=objs(pRows),pl=[],by={};
P.forEach(function(p){var n=p.player;if(!n||pl.indexOf(n)>-1)return;pl.push(n);
Object.keys(p).forEach(function(k){if(k==="player"||p[k]==="")return;
var rk=normRound(k),x=by[rk]=by[rk]||{played:[],tries:{}};
if(x.played.indexOf(n)<0)x.played.push(n);var t=parseInt(p[k],10)||0;if(t>0)x.tries[n]=(x.tries[n]||0)+t;});});
var gs=[],up=[],bz=[];
G.forEach(function(g,i){
if(!g.round||!g.opponent)return;
var when=g.round+(g.date?" · "+g.date:"");
if(/\bbye\b/i.test(g.opponent)){bz.push({bye:true,ord:i,when:when,date:g.date});return}
if(g.us===""||g.them===""){up.push({opp:g.opponent,when:when,time:g.time||"",ord:i});return}
var x=by[normRound(g.round)]||{played:[],tries:{}};
gs.push({opp:g.opponent,when:when,us:+g.us||0,them:+g.them||0,played:x.played,tries:x.tries,writeup:g.writeup||"",ord:i});});
return {players:pl,games:gs,upcoming:up,byes:bz}}
var sortK="tries",sortDesc=true;
function renderTable(){
var r=rows.slice().sort(function(a,b){
var x=a[sortK],y=b[sortK];
var c=typeof x==="string"?x.localeCompare(y):x-y;
return sortDesc?-c:c;});
document.querySelector("#stats tbody").innerHTML=r.map(function(p){
return "<tr><td>"+esc(p.name)+"</td><td>"+p.gp+"</td><td>"+p.tries+"</td><td>"+p.tpg.toFixed(1)+"</td><td>"+p.top+"</td></tr>";}).join("");
document.querySelectorAll("#stats th").forEach(function(th){
if(th.dataset.k===sortK)th.setAttribute("aria-sort",sortDesc?"descending":"ascending");else th.removeAttribute("aria-sort");});
}
document.querySelectorAll("#stats th").forEach(function(th){
th.querySelector("button").addEventListener("click",function(){
var k=th.dataset.k;
if(sortK===k)sortDesc=!sortDesc;else{sortK=k;sortDesc=th.dataset.t!=="s";}
renderTable();});});
var cols=['#e8590c','#2f6fdb','#1f9d55','#c2358a','#8a5cf5','#b07d00','#0f9fb0','#d64545'];
var ini={};
function setInitials(){var used={};ini={};players.forEach(function(n){var b=n.split(/\s+/).map(function(w){return w.charAt(0).toUpperCase()}).join(''),k=b,c=2;while(used[k]){k=b+c++}used[k]=1;ini[n]=k;});}
/* Turn the drawn SVG into a PNG <img> so it can be long-pressed / right-clicked and copied or saved as a normal image.
   CSS colour variables are swapped for real colours first, and the chart gets a solid background. */
var chartTok=0;
function chartToImage(){
var box=document.getElementById("chart"),svg=box.querySelector("svg"),tok=++chartTok;
try{
if(!svg||!window.XMLSerializer)return;
var cs=getComputedStyle(document.documentElement),xml=new XMLSerializer().serializeToString(svg);
["--line","--muted","--surface"].forEach(function(v){xml=xml.split("var("+v+")").join(cs.getPropertyValue(v).trim())});
var vb=svg.viewBox.baseVal,W=vb.width,H=vb.height,sc=Math.min(3,Math.max(2,Math.ceil(window.devicePixelRatio||2)));
xml=xml.replace('width="100%"','width="'+W+'" height="'+H+'"').replace("<svg ",'<svg font-family="Arial,Helvetica,sans-serif" ');
var alt=svg.getAttribute("aria-label")||"Chart",img=new Image();
img.onload=function(){try{
if(tok!==chartTok)return;
var c=document.createElement("canvas");c.width=W*sc;c.height=H*sc;
var x=c.getContext("2d");x.fillStyle=cs.getPropertyValue("--surface").trim()||"#fff";x.fillRect(0,0,c.width,c.height);
x.drawImage(img,0,0,c.width,c.height);
var png=c.toDataURL("image/png"),out=new Image();
out.alt=alt;out.src=png;out.style.cssText="display:block;width:100%;height:auto";
box.innerHTML="";box.appendChild(out);
}catch(e){}};
img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(xml);
}catch(e){}}
function drawChart(){
var sco=players.filter(function(n){return games.some(function(g){return g.tries[n]})});
if(!sco.length){document.getElementById("chart").innerHTML=emptyMsg("No tries yet.");return}
var rounds=games.map(function(g){return g.when.split(" · ")[0]});
function cum(n,i){var t=0;for(var k=0;k<=i;k++)t+=games[k].tries[n]||0;return t}
var y0=Math.max.apply(null,[3].concat(sco.map(function(n){return cum(n,games.length-1)})));
var step=y0<=6?1:Math.ceil(y0/5);
var ymax=Math.ceil(y0/step)*step;
var CW=640,CL=56,CR=32,CT=28,CB=40,ih=Math.max(202,ymax*26),CH=ih+CT+CB,iw=CW-CL-CR;
var PX=42;
function cx(i){return games.length<2?CL+iw/2:CL+PX+(iw-2*PX)*i/(games.length-1)}
function cy(v){return CT+ih-ih*v/ymax}
function off(n,i){var v=cum(n,i);var g=sco.filter(function(m){return cum(m,i)===v});return (g.indexOf(n)-(g.length-1)/2)*(g.length>1?26:0)}
var s='<svg viewBox="0 0 '+CW+' '+CH+'" width="100%" role="img" aria-label="Meat pies scored by each player in each round" style="display:block">';
for(var v=0;v<=ymax;v+=step){s+='<line x1="'+CL+'" x2="'+(CW-CR)+'" y1="'+cy(v)+'" y2="'+cy(v)+'" style="stroke:var(--line)"/><text x="'+(CL-8)+'" y="'+(cy(v)+4)+'" text-anchor="end" font-size="12" style="fill:var(--muted)">'+v+'</text>';}
s+='<g transform="translate(6,'+(CT+ih/2-12)+')" role="img" aria-label="Meat pie"><path d="M3.5 13H20.5L18.5 21H5.5Z" fill="#a8692a"/><path d="M3 13C3 5 21 5 21 13Z" fill="#e2a24b"/><path d="M6 10C8 7 13 6.5 16 8" fill="none" stroke="#f3c477" stroke-width="1.5" stroke-linecap="round"/><ellipse cx="12" cy="8.2" rx="3.2" ry="1.5" fill="#c0392b"/><path d="M7.5 16H16.5" stroke="#8a5220" stroke-width="1" stroke-dasharray="1.5 1.5"/></g>';
var dsv='';
sco.forEach(function(n,j){var c=cols[j%cols.length],xy=games.map(function(g,i){return [cx(i)+off(n,i),cy(cum(n,i))]}).filter(function(p,i){return cum(n,i)>0});
if(xy.length>1)s+='<polyline fill="none" stroke-width="2.5" stroke-linejoin="round" points="'+xy.map(function(p){return p[0]+','+p[1]}).join(' ')+'" style="stroke:'+c+'"/>';
xy.forEach(function(p){dsv+='<circle cx="'+p[0]+'" cy="'+p[1]+'" r="11" style="fill:'+c+'"/><text x="'+p[0]+'" y="'+(p[1]+4)+'" text-anchor="middle" font-size="10" font-weight="700" style="fill:#fff">'+esc(ini[n])+'</text>';});});
s+=dsv;
rounds.forEach(function(r,i){s+='<text x="'+cx(i)+'" y="'+(CH-14)+'" text-anchor="middle" font-size="12" style="fill:var(--muted)">'+esc(r)+'</text>';});
s+='</svg>';
document.getElementById("chart").innerHTML=s;chartToImage();}
function setRecord(w,l,d,t,c){document.getElementById("rW").textContent=w;document.getElementById("rL").textContent=l;document.getElementById("rD").textContent=d;document.getElementById("rT").textContent=t;document.getElementById("rC").textContent=c;}
function carousel(box,start,res){
var cards=[].slice.call(box.querySelectorAll(".game")),n=cards.length,track=box.querySelector(".track"),cur=start;
if(n<2)return null;
var L=document.createElement("button"),R=document.createElement("button"),dots=document.createElement("div"),db=[];
L.className="arr l";R.className="arr r";
L.setAttribute("aria-label","Earlier game");R.setAttribute("aria-label","Later game");
L.textContent="\u2039";R.textContent="\u203a";
dots.className="dots"+(res?" badges":"");
for(var k=0;k<n;k++){(function(i){var b=document.createElement("button"),r=res&&res[i];if(r)b.setAttribute("data-r",r.t);b.setAttribute("aria-label",cards[i].querySelector(".when").textContent+(r?", "+r.w:""));b.addEventListener("click",function(){show(i)});db[i]=b;dots.appendChild(b);})(k);}
box.appendChild(L);box.appendChild(R);box.appendChild(dots);
function show(i){cur=i;track.style.transform="translateX(-"+i*100+"%)";track.style.height=cards[i].offsetHeight+"px";cards.forEach(function(c,j){c.setAttribute("aria-hidden",j===i?"false":"true");db[j].setAttribute("aria-current",j===i?"true":"false")});L.disabled=i<=0;R.disabled=i>=n-1;}
L.addEventListener("click",function(){if(cur>0)show(cur-1)});
R.addEventListener("click",function(){if(cur<n-1)show(cur+1)});
var x0=null;
box.addEventListener("touchstart",function(e){x0=e.touches[0].clientX},{passive:true});
box.addEventListener("touchend",function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;x0=null;if(dx>50&&cur>0)show(cur-1);else if(dx<-50&&cur<n-1)show(cur+1)});
show(start);
return function(){show(cur)};
}
function drawUpcoming(){
var box=document.getElementById("upcoming");showFns.up=null;
var items=upcoming.concat(byes.filter(function(b){return !datePassed(b.date)})).sort(function(a,b){return a.ord-b.ord});
if(!items.length){box.innerHTML='<div class="game" style="padding:16px">'+emptyMsg("No upcoming fixtures right now.")+'</div>';return}
box.innerHTML='<div class="track">'+items.map(function(u){
if(u.bye)return '<div class="game"><div class="gh up"><span class="opp">Bye<span class="when">'+esc(u.when)+'</span></span><span class="score">No game</span></div></div>';
return '<div class="game"><div class="gh up"><span class="opp">vs '+esc(u.opp)+'<span class="when">'+esc(u.when)+'</span></span>'+(u.time?'<span class="score">'+esc(u.time)+'</span>':'')+'</div></div>'}).join("")+"</div>";
showFns.up=carousel(box,0);}
/* scorers sorted by tries; "top" = whoever scored the most in a game (ties included), only when that was 2+ tries */
function topOf(g){var sn=Object.keys(g.tries).sort(function(a,b){return g.tries[b]-g.tries[a]||a.localeCompare(b)});
var mx=sn.length?g.tries[sn[0]]:0;
return {sn:sn,mx:mx,top:mx>=2?sn.filter(function(n){return g.tries[n]===mx}):[]}}
function drawGames(){
var w=0,l=0,d=0,t=0,cc=0,box=document.getElementById("games");
showFns.games=null;
var rv=games.concat(byes.filter(function(b){return datePassed(b.date)})).sort(function(a,b){return a.ord-b.ord});
if(!rv.length){box.innerHTML='<div class="game" style="padding:16px">'+emptyMsg("No games yet.")+'</div>';setRecord(0,0,0,0,0);return}
box.innerHTML='<div class="track">'+rv.map(function(g){
if(g.bye)return '<div class="game"><div class="gh"><span class="res D">B</span><span class="opp">Bye<span class="when">'+esc(g.when)+'</span></span></div><div class="gd"><p>No game this round.</p></div></div>';
var r=g.us>g.them?"W":g.us<g.them?"L":"D";
if(r==="W")w++;else if(r==="L")l++;else d++;
t+=g.us;cc+=g.them;
var tp=topOf(g),sn=tp.sn,mx=tp.mx,top=tp.top;
var sc=sn.map(function(n){return esc(ini[n])+(g.tries[n]>1?" ("+g.tries[n]+")":"")}).join(", ");
var ts=top.length?'<p class="ts"><b><span class="star">★</span> Top scorer'+(top.length>1?"s":"")+':</b> <span class="tsn">'+top.map(esc).join(" &amp; ")+" ("+mx+(top.length>1?" each":"")+")</span></p>":"";
return '<div class="game"><div class="gh"><span class="res '+r+'">'+r+'</span><span class="opp">vs '+esc(g.opp)+'<span class="when">'+esc(g.when)+'</span></span><span class="score">'+g.us+" – "+g.them+'</span></div><div class="gd">'+(g.played.length?ts+'<p><b>Scored:</b> '+(sc||"–")+'</p><p><b>Played ('+g.played.length+'):</b> '+g.played.map(function(n){return esc(ini[n])}).join(", ")+"</p>":'<p><b>Line-up and scorers:</b> to come</p>')+"</div>"+(g.writeup?'<div class="wu"><b>Captain Kizza’s write-up</b>'+g.writeup.split("\n").map(function(x){return "<p>"+esc(x)+"</p>"}).join("")+"</div>":"")+"</div>";}).join("")+"</div>";
setRecord(w,l,d,t,cc);
var rs=rv.map(function(g){return g.bye?{t:"B",w:"bye"}:g.us>g.them?{t:"W",w:"win"}:g.us<g.them?{t:"L",w:"loss"}:{t:"D",w:"draw"}});
showFns.games=carousel(box,rv.length-1,rs);
}
["resize","load"].forEach(function(e){window.addEventListener(e,function(){Object.keys(showFns).forEach(function(k){if(showFns[k])showFns[k]()})})});
try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(){drawChart()})}catch(e){}
function renderAll(){
setInitials();
rows=players.map(function(n){var gp=0,t=0,ts=0;games.forEach(function(g){if(g.played.indexOf(n)>-1)gp++;t+=(g.tries[n]||0);if(topOf(g).top.indexOf(n)>-1)ts++});return {name:n,gp:gp,tries:t,tpg:gp?t/gp:0,top:ts};});
renderTable();drawChart();drawUpcoming();drawGames();}
function note(txt){document.getElementById("feedNote").textContent=txt}
function ago(t){var m=Math.round((Date.now()-t)/60000);
if(m<2)return "just now";if(m<60)return m+" min ago";
var h=Math.round(m/60);if(h<48)return h+" h ago";return Math.round(h/24)+" days ago"}
function hasCols(rows,need){var h=(rows[0]||[]).map(function(x){return x.trim().toLowerCase()});
return need.every(function(k){return h.indexOf(k)>-1})}
function fetchText(u){
var c=new AbortController(),t=setTimeout(function(){c.abort()},10000);
return fetch(u+(u.indexOf("?")>-1?"&":"?")+"_="+Date.now(),{cache:"no-store",signal:c.signal})
.then(function(r){clearTimeout(t);if(!r.ok)throw new Error("http "+r.status);return r.text()},
function(e){clearTimeout(t);throw e})}
function load(){
if(!/^https?:/.test(GAMES_CSV)||!/^https?:/.test(PLAYS_CSV)){loading=false;if(!cachedAt)renderAll();return}
if(cachedAt)note("Showing results saved "+ago(cachedAt)+", checking for updates…");
Promise.all([GAMES_CSV,PLAYS_CSV].map(fetchText)).then(function(a){
var gr=parseCSV(a[0]),pr=parseCSV(a[1]);
/* an error page or the wrong tab won't have these columns, so treat it as a failed load */
if(!hasCols(gr,["round","opponent"])||!hasCols(pr,["player"]))throw new Error("unexpected sheet format");
var d=buildData(gr,pr),s=JSON.stringify(d);
try{localStorage.setItem(KEY,JSON.stringify({t:Date.now(),d:d}))}catch(e){}
loading=false;failed=false;
if(s!==shown){ /* only redraw if something actually changed */
players=d.players;games=d.games;upcoming=d.upcoming;byes=d.byes;
shown=s;renderAll();
}
cachedAt=0;note("");
}).catch(function(){
loading=false;failed=true;
if(cachedAt)note("Couldn’t load the latest results, showing a copy saved "+ago(cachedAt)+".");
else{note("Couldn’t load the latest results.");renderAll()}
});}
try{localStorage.removeItem("boydex-sheet-v4")}catch(e){}
var cached=null;
try{var c=JSON.parse(localStorage.getItem(KEY)||"null");
if(c&&c.d&&c.d.players&&c.d.games){cached=c.d;cachedAt=c.t||Date.now()}}catch(e){}
if(cached){players=cached.players;games=cached.games;upcoming=cached.upcoming||[];byes=cached.byes||[];shown=JSON.stringify(cached);loading=false}
renderAll();
load();
