/* SETTINGS: the site reads three published tabs of your Google Sheet (File > Share > Publish to web, one tab at a time, as CSV).
   Paste each link between the quotes. A missing or broken link shows a warning at the top of the page. */
var GAMES_CSV="https://docs.google.com/spreadsheets/d/e/2PACX-1vQfEcKzSYoKwQmiYZIDSw1YrvutPcr3DywwWhSuT3bhpi2dVzlSn90lNTLaMoIDb0QTPQROBUQIMmT-/pub?gid=1675859716&single=true&output=csv";
var PLAYS_CSV="https://docs.google.com/spreadsheets/d/e/2PACX-1vQfEcKzSYoKwQmiYZIDSw1YrvutPcr3DywwWhSuT3bhpi2dVzlSn90lNTLaMoIDb0QTPQROBUQIMmT-/pub?gid=167276962&single=true&output=csv";
var RECORD_CSV="https://docs.google.com/spreadsheets/d/e/2PACX-1vQfEcKzSYoKwQmiYZIDSw1YrvutPcr3DywwWhSuT3bhpi2dVzlSn90lNTLaMoIDb0QTPQROBUQIMmT-/pub?gid=1455900844&single=true&output=csv";
/* The sheet does the simple sums and counts (totals, record, data checks). This file does the shaping and display. */
var KEY="boydex-sheet-v8";
var SRC=[
{k:"games",name:"Games",url:function(){return GAMES_CSV},need:["round","opponent","status","result"]},
{k:"players",name:"Players",url:function(){return PLAYS_CSV},need:["player","colour","games","tries"]},
{k:"record",name:"Record",url:function(){return RECORD_CSV},need:["stat","total"]}];
var data={games:null,players:null,record:null},errs={},showFns={},loading=true,cachedAt=0,shown=null,M={};
function emptyMsg(def,k){return loading?"Loading…":errs[k]?"Couldn’t load this section.":def}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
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
/* "Round 1", "round  1", "Rd 1", "R01" etc. all become "round 1" so the sheets always match */
function normRound(s){return String(s||"").replace(/[\u00a0\s]+/g," ").trim().toLowerCase().replace(/^(round|rnd|rd|r)\.?\s*0*(\d+)\b/,"round $2")}
function cleanColour(c){c=String(c||"").trim();if(/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c))c="#"+c;return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)?c.toLowerCase():""}
function hasCols(rows,need){var h=(rows[0]||[]).map(function(x){return x.trim().toLowerCase()});
return need.every(function(k){return h.indexOf(k)>-1})}
function nv(v){var n=parseFloat(v);return isNaN(n)?0:n}
/* one object per sheet row, in sheet order (idx = row position, so a round's number is idx+1) */
function objsAt(rows){var h=(rows[0]||[]).map(function(x){return x.trim().toLowerCase()});
return rows.slice(1).map(function(r,i){var o={idx:i};h.forEach(function(k,j){if(k)o[k]=(r[j]||"").trim()});return o})}
function parseGames(rows){return objsAt(rows).filter(function(g){return g.status}).map(function(g){
return {idx:g.idx,round:g.round,opp:g.opponent,time:g.time,when:g.round+(g.date?" · "+g.date:""),status:g.status,res:g.result,us:g.us,them:g.them,
writeup:g.writeup||"",writer:g.writer||""}})}
var FIXED=["idx","player","colour","games","tries","tries per game","top scorer count","check"];
function parsePlayers(rows){return objsAt(rows).filter(function(s){return s.player}).map(function(s){var r={};
Object.keys(s).forEach(function(k){if(FIXED.indexOf(k)<0&&s[k]!=="")r[normRound(k)]=s[k]});
return {name:s.player,colour:cleanColour(s.colour),gp:s.games,tries:s.tries,tpg:s["tries per game"],top:s["top scorer count"],rounds:r}})}
function parseRecord(rows){var q={};rows.slice(1).forEach(function(r){if(r[0])q[r[0].trim().toLowerCase()]=(r[1]||"").trim()});
var ok=["wins","losses","draws","meat pies","tries conceded","difference"].every(function(k){return q[k]!==undefined&&q[k]!==""});
return ok?{w:q["wins"],l:q["losses"],d:q["draws"],t:q["meat pies"],c:q["tries conceded"],x:q["difference"]}:null}
/* ---- worked out here from the sheet's raw entries ---- */
var spare=['#e8590c','#2f6fdb','#1f9d55','#c2358a','#8a5cf5','#d9a400','#0f9fb0','#d64545','#7a4b2a','#3aa0ff','#6cae1f','#ff7fa8','#5e6b7a','#b5179e','#2a9d8f','#f4a261'];
function build(){var m={ini:{},col:{},tr:{},cards:{},played:[]};
var P=data.players||[],G=data.games||[];
var used={};P.forEach(function(p){var b=p.name.split(/\s+/).map(function(w){return w.charAt(0)}).join("").toUpperCase(),k=b,c=2;while(used[k]){k=b+c++}used[k]=1;m.ini[p.name]=k});
var cu={};P.forEach(function(p){if(p.colour){m.col[p.name]=p.colour;cu[p.colour]=1}});
P.forEach(function(p){if(m.col[p.name])return;var c=null,i;for(i=0;i<spare.length;i++)if(!cu[spare[i]]){c=spare[i];break}
if(!c)c=spare[Object.keys(m.col).length%spare.length];m.col[p.name]=c;cu[c]=1});
m.played=G.filter(function(g){return g.status==="Played"});
/* per game: who scored (most tries first, ties alphabetical), top scorers, who played */
m.played.forEach(function(g){var rk=normRound(g.round),e=[];
P.forEach(function(p){var v=p.rounds[rk];if(v!==undefined)e.push({p:p,t:nv(v)})});
var sc=e.filter(function(x){return x.t>0}).sort(function(a,b){return b.t-a.t||a.p.name.localeCompare(b.p.name)});
var mx=sc.length?sc[0].t:0,tops=mx>=2?sc.filter(function(x){return x.t===mx}):[];
m.cards[g.idx]={n:e.length,scored:sc.map(function(x){return m.ini[x.p.name]+(x.t>1?" ("+x.t+")":"")}).join(", "),
played:e.map(function(x){return m.ini[x.p.name]}).join(", "),
topLabel:tops.length?(tops.length>1?"Top scorers":"Top scorer"):"",topNames:tops.map(function(x){return x.p.name}).join(" & "),topTries:mx+(tops.length>1?" each":"")}});
/* trend: best-fit line through a player's tries per game (x = round number) */
P.forEach(function(p){var xs=[],ys=[];m.played.forEach(function(g){var v=p.rounds[normRound(g.round)];if(v!==undefined){xs.push(g.idx+1);ys.push(nv(v))}});
var n=xs.length,t={slope:0,t0:null,t1:null};
if(n>1){var sx=0,sy=0,sxy=0,sxx=0,i;for(i=0;i<n;i++){sx+=xs[i];sy+=ys[i];sxy+=xs[i]*ys[i];sxx+=xs[i]*xs[i]}
var den=n*sxx-sx*sx,b=den?(n*sxy-sx*sy)/den:0,a=(sy-b*sx)/n;
t={slope:b,t0:a+b*(m.played[0].idx+1),t1:a+b*(m.played[m.played.length-1].idx+1)}}
m.tr[p.name]=t});
return m}
/* ---- player stats table ---- */
var sortK="tries",sortDesc=true;
function sparkScale(){var mx=1;(data.players||[]).forEach(function(p){M.played.forEach(function(g){var v=p.rounds[normRound(g.round)];if(v!==undefined&&nv(v)>mx)mx=nv(v)})});return mx}
function spark(p,mx){var played=M.played,t=M.tr[p.name],c=M.col[p.name];
var W=60,H=30,pd=3,pts=[],n=played.length;if(!n)return "–";
function X(j){return n<2?W/2:pd+(W-2*pd)*j/(n-1)}
function Y(v){return H-pd-(H-2*pd)*v/mx}
played.forEach(function(g,j){var v=p.rounds[normRound(g.round)];if(v!==undefined)pts.push([X(j),Y(nv(v))])});
if(!pts.length)return "–";
var s='<svg class="spark" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="Tries per game trend for '+esc(p.name)+'">';
if(t.t0!==null&&n>1){var tc=t.slope>0?"var(--win)":t.slope<0?"var(--loss)":"var(--muted)";
s+='<line x1="'+X(0)+'" y1="'+Y(t.t0)+'" x2="'+X(n-1)+'" y2="'+Y(t.t1)+'" stroke-width="2" stroke-dasharray="3 2.5" stroke-linecap="round" style="stroke:'+tc+'"><title>Trend line</title></line>'}
if(pts.length>1)s+='<polyline fill="none" stroke-width="1.6" stroke-linejoin="round" points="'+pts.map(function(q){return q[0]+","+q[1]}).join(" ")+'" style="stroke:'+c+'"/>';
pts.forEach(function(q){s+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="1.9" style="fill:'+c+'"/>'});
return s+"</svg>"}
function sv(p,k){return k==="name"?p.name:k==="slope"?M.tr[p.name].slope:nv(p[k])}
function renderTable(){var tb=document.querySelector("#stats tbody");
if(!data.players){tb.innerHTML='<tr><td colspan="6" style="text-align:left;white-space:normal">'+emptyMsg("No players yet.","players")+"</td></tr>";return}
var mx=sparkScale();
var r=data.players.slice().sort(function(a,b){var x=sv(a,sortK),y=sv(b,sortK),c=typeof x==="string"?x.localeCompare(y):x-y;return sortDesc?-c:c});
tb.innerHTML=r.map(function(p){return "<tr><td>"+esc(p.name)+"</td><td>"+esc(p.gp)+"</td><td>"+esc(p.tries)+"</td><td>"+esc(p.tpg)+"</td><td>"+esc(p.top)+'</td><td class="tr">'+(data.games?spark(p,mx):"–")+"</td></tr>"}).join("");
document.querySelectorAll("#stats th").forEach(function(th){
if(th.dataset.k===sortK)th.setAttribute("aria-sort",sortDesc?"descending":"ascending");else th.removeAttribute("aria-sort")})}
document.querySelectorAll("#stats th").forEach(function(th){
th.querySelector("button").addEventListener("click",function(){var k=th.dataset.k;
if(sortK===k)sortDesc=!sortDesc;else{sortK=k;sortDesc=th.dataset.t!=="s"}
renderTable()})});
/* white or dark lettering, whichever reads better on the player's colour */
function inkOn(c){var h=c.slice(1);if(h.length===3)h=h.replace(/./g,"$&$&");
var l=(0.299*parseInt(h.substr(0,2),16)+0.587*parseInt(h.substr(2,2),16)+0.114*parseInt(h.substr(4,2),16))/255;return l>0.62?"#111827":"#fff"}
/* Turn the drawn SVG into a PNG <img> so it can be long-pressed / right-clicked and copied or saved as a normal image.
   CSS colour variables are swapped for real colours first, and the chart gets a solid background. */
var chartTok=0,chartTips=[],chartDim={w:640};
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
var box=document.getElementById("chart");chartTips=[];
if(!data.players||!data.games){box.innerHTML=emptyMsg("No tries yet.",data.players?"games":"players");return}
var games=M.played;
var sco=data.players.filter(function(p){return games.some(function(g){return nv(p.rounds[normRound(g.round)])>0})});
if(!sco.length||!games.length){box.innerHTML=emptyMsg("No tries yet.","players");return}
var rounds=games.map(function(g){return g.round});
function cum(p,i){var t=0;for(var k=0;k<=i;k++)t+=nv(p.rounds[normRound(games[k].round)]);return t}
var y0=Math.max.apply(null,[3].concat(sco.map(function(p){return cum(p,games.length-1)})));
var step=y0<=6?1:Math.ceil(y0/5);
var ymax=Math.ceil(y0/step)*step;
var lastI=games.length-1;
/* label width is known up front, so the plot can run right up to the labels */
function labW(p){return Math.round((M.ini[p.name].length+3+String(cum(p,lastI)).length)*6.6+14)}
var maxW=Math.max.apply(null,sco.map(labW));
var CW=640,CL=28,CT=46,CB=40,ih=Math.max(202,ymax*26),CH=ih+CT+CB,PX=14;
var X0=CL+PX,X1=CW-4-maxW-10;chartDim.w=CW;
function cx(i){return games.length<2?(X0+X1)/2:X0+(X1-X0)*i/(games.length-1)}
function cy(v){return CT+ih-ih*v/ymax}
var C=sco.map(function(p){return games.map(function(g,i){return cum(p,i)})});
/* Players on the same total are nudged apart so they don't hide each other. The nudge is worked out per "run"
   (a stretch of rounds where a player's total doesn't change) and stays constant for the whole run, so a flat
   line stays flat and a line never appears to dip between rounds. */
var OFF=sco.map(function(){return games.map(function(){return 0})});
(function(){var runs=[],byV={},groups=[],maxPk=1;
sco.forEach(function(p,pi){var i=0;while(i<games.length){var v=C[pi][i],j=i;while(j+1<games.length&&C[pi][j+1]===v)j++;if(v>0)runs.push({pi:pi,v:v,a:i,b:j,lane:0,pk:1});i=j+1}});
runs.sort(function(x,y){return x.a-y.a||x.pi-y.pi});
runs.forEach(function(r){(byV[r.v]=byV[r.v]||[]).push(r)});
/* runs on the same total whose rounds overlap (directly or through a chain) form a group that shares the nudge layout */
Object.keys(byV).forEach(function(v){var cur=null,end=-1;byV[v].forEach(function(r){if(!cur||r.a>end){cur=[];groups.push(cur);end=r.b}else end=Math.max(end,r.b);cur.push(r)})});
groups.forEach(function(g){
g.forEach(function(r,k){var used={};for(var m=0;m<k;m++)if(g[m].b>=r.a)used[g[m].lane]=1;var l=0;while(used[l])l++;r.lane=l});
var pk=1;for(var i=0;i<games.length;i++){var n=g.filter(function(r){return r.a<=i&&i<=r.b}).length;if(n>pk)pk=n}
g.forEach(function(r){r.pk=pk});if(pk>maxPk)maxPk=pk});
/* 5px apart normally; squeezed for big ties so the spread never beats the height of one try */
var SP=maxPk>1?Math.min(5,(ih/ymax-6)/(maxPk-1)):0;
runs.forEach(function(r){var o=(r.lane-(r.pk-1)/2)*SP;for(var i=r.a;i<=r.b;i++)OFF[r.pi][i]=o})})();
var s='<svg viewBox="0 0 '+CW+' '+CH+'" width="100%" role="img" aria-label="Meat pies scored by each player in each round" style="display:block">';
for(var v=0;v<=ymax;v+=step){s+='<line x1="'+CL+'" x2="'+(X1+PX)+'" y1="'+cy(v)+'" y2="'+cy(v)+'" style="stroke:var(--line)"/><text x="'+(CL-8)+'" y="'+(cy(v)+4)+'" text-anchor="end" font-size="12" style="fill:var(--muted)">'+v+'</text>';}
var sm='',lab='',labs=[];
var lead=Math.max.apply(null,sco.map(function(p){return cum(p,lastI)}));
sco.forEach(function(p,pi){var c=M.col[p.name],xy=games.map(function(g,i){return [cx(i),cy(C[pi][i])+OFF[pi][i],i]}).filter(function(q){return C[pi][q[2]]>0});
if(xy.length>1)s+='<polyline fill="none" stroke-width="2.5" stroke-linejoin="round" points="'+xy.map(function(q){return q[0]+','+q[1]}).join(' ')+'" style="stroke:'+c+'"/>';
xy.forEach(function(q){chartTips.push({x:q[0],y:q[1],n:p.name,c:c,r:rounds[q[2]],t:C[pi][q[2]],a:nv(p.rounds[normRound(games[q[2]].round)])});sm+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="3.5" stroke-width="1.5" style="fill:'+c+';stroke:var(--surface)"/>';});
var e=xy[xy.length-1];labs.push({p:p,c:c,x:e[0],y0:e[1],y:e[1],t:cum(p,lastI)});});
/* labels sit to the right of each line's end; spread them apart where totals are close or equal */
var GAP=22;labs.sort(function(a,b){return a.y-b.y});
for(var it=0;it<40;it++){var moved=false;for(var a=1;a<labs.length;a++){var d=labs[a].y-labs[a-1].y;if(d<GAP-0.01){var h=(GAP-d)/2;labs[a-1].y-=h;labs[a].y+=h;moved=true}}if(!moved)break}
var lx=cx(lastI)+10;
labs.forEach(function(l){l.y=Math.min(CT+ih+4,Math.max(CT,l.y));var txt=M.ini[l.p.name]+" - "+l.t,w=labW(l.p),ink=inkOn(l.c);
lab+='<line x1="'+l.x+'" y1="'+l.y0+'" x2="'+lx+'" y2="'+l.y+'" stroke-width="1.5" style="stroke:'+l.c+'"/>';
lab+='<rect x="'+lx+'" y="'+(l.y-10)+'" width="'+w+'" height="20" rx="5" style="fill:'+l.c+'"/><text x="'+(lx+w/2)+'" y="'+(l.y+4)+'" text-anchor="middle" font-size="11" font-weight="700" style="fill:'+ink+'">'+esc(txt)+'</text>';
if(l.t===lead)lab+='<g transform="translate('+(lx+w/2-14)+','+(l.y-36)+') scale(1.17)" role="img" aria-label="Leader"><path d="M3.5 13H20.5L18.5 21H5.5Z" fill="#a8692a"/><path d="M3 13C3 5 21 5 21 13Z" fill="#e2a24b"/><path d="M6 10.5C8 8 12 7.5 15 8.5" fill="none" stroke="#f3c477" stroke-width="1.3" stroke-linecap="round"/><path d="M7.5 16H16.5" stroke="#8a5220" stroke-width="1" stroke-dasharray="1.5 1.5"/><path d="M7.6 7.4L6.6 1.4L9.8 4L12 0.6L14.2 4L17.4 1.4L16.4 7.4Z" fill="#f5b301" stroke="#a87400" stroke-width="0.9" stroke-linejoin="round"/></g>';});
s+=sm+lab;
rounds.forEach(function(r,i){s+='<text x="'+cx(i)+'" y="'+(CH-14)+'" text-anchor="middle" font-size="12" style="fill:var(--muted)">'+esc(r)+'</text>';});
s+='</svg>';
box.innerHTML=s;chartToImage();}

/* Hover (mouse) or tap (touch) a point on the meat pies chart to see that player's score for the round.
   Listens on the chart box so it works on the drawn SVG and on the PNG it is swapped for, and leaves long-press / right-click on the image alone. */
(function(){
var box=document.getElementById("chart");
function els(){var tip=box.querySelector(".tip"),ring=box.querySelector(".tipring");
if(!tip){tip=document.createElement("div");tip.className="tip";tip.setAttribute("role","status");box.appendChild(tip)}
if(!ring){ring=document.createElement("div");ring.className="tipring";box.appendChild(ring)}
return {tip:tip,ring:ring}}
function hide(){var tip=box.querySelector(".tip"),ring=box.querySelector(".tipring");
if(tip)tip.style.display="none";if(ring)ring.style.display="none";box.style.cursor=""}
function find(e){var el=box.querySelector("img,svg");if(!el||!chartTips.length)return null;
var r=el.getBoundingClientRect();if(!r.width)return null;
var k=r.width/chartDim.w,mx=e.clientX-r.left,my=e.clientY-r.top,best=null,bd=Infinity;
chartTips.forEach(function(t){var dx=t.x*k-mx,dy=t.y*k-my,d=dx*dx+dy*dy;if(d<bd){bd=d;best=t}});
var lim=e.pointerType==="mouse"?14:26;
return bd<=lim*lim?{t:best,k:k,r:r}:null}
function show(h){var o=els(),t=h.t,br=box.getBoundingClientRect(),
px=h.r.left-br.left-box.clientLeft+t.x*h.k,py=h.r.top-br.top-box.clientTop+t.y*h.k;
o.tip.innerHTML='<span class="sw" style="background:'+esc(t.c)+'"></span><b>'+esc(t.n)+'</b><br>'+esc(t.r)+': <b>'+t.t+'</b> '+(t.t===1?"meat pie":"meat pies")+(t.a>0?' (+'+t.a+' this round)':'');
o.tip.style.display="block";
var w=o.tip.offsetWidth,hh=o.tip.offsetHeight,left=Math.max(4,Math.min(px-w/2,box.clientWidth-w-4)),top=py-hh-12;
if(top<4)top=py+12;
o.tip.style.left=left+"px";o.tip.style.top=top+"px";
o.ring.style.left=px+"px";o.ring.style.top=py+"px";o.ring.style.display="block";box.style.cursor="pointer"}
box.addEventListener("pointermove",function(e){if(e.pointerType!=="mouse")return;var h=find(e);if(h)show(h);else hide()});
box.addEventListener("pointerleave",function(e){if(e.pointerType==="mouse")hide()});
box.addEventListener("click",function(e){var h=find(e);if(h)show(h);else hide()});
document.addEventListener("click",function(e){if(!box.contains(e.target))hide()});
window.addEventListener("resize",hide);
})();
function setRecord(rc){var map=[["W","w"],["L","l"],["D","d"],["T","t"],["C","c"],["X","x"]];
map.forEach(function(p){var v=rc?rc[p[1]]:"–";document.getElementById("r"+p[0]).textContent=String(v).replace(/^-/,"\u2212")})}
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
if(!data.games){box.innerHTML='<div class="game" style="padding:16px">'+emptyMsg("No upcoming fixtures right now.","games")+'</div>';return}
var items=data.games.filter(function(g){return g.status==="Upcoming"||g.status==="Upcoming bye"});
if(!items.length){box.innerHTML='<div class="game" style="padding:16px">'+emptyMsg("No upcoming fixtures right now.","games")+'</div>';return}
box.innerHTML='<div class="track">'+items.map(function(u){
if(u.status==="Upcoming bye")return '<div class="game"><div class="gh up"><span class="opp">Bye<span class="when">'+esc(u.when)+'</span></span><span class="score">No game</span></div></div>';
return '<div class="game"><div class="gh up"><span class="opp">vs '+esc(u.opp)+'<span class="when">'+esc(u.when)+'</span></span>'+(u.time?'<span class="score">'+esc(u.time)+'</span>':'')+'</div></div>'}).join("")+"</div>";
showFns.up=carousel(box,0);}
function drawGames(){
var box=document.getElementById("games");showFns.games=null;
if(!data.games){box.innerHTML='<div class="game" style="padding:16px">'+emptyMsg("No games yet.","games")+'</div>';return}
var rv=data.games.filter(function(g){return g.status==="Played"||g.status==="Past bye"});
if(!rv.length){box.innerHTML='<div class="game" style="padding:16px">'+emptyMsg("No games yet.","games")+'</div>';return}
box.innerHTML='<div class="track">'+rv.map(function(g){
if(g.status==="Past bye")return '<div class="game"><div class="gh"><span class="res D">B</span><span class="opp">Bye<span class="when">'+esc(g.when)+'</span></span></div><div class="gd"><p>No game this round.</p></div></div>';
var c=M.cards[g.idx]||{n:0},ts=c.topLabel?'<p class="ts"><b><span class="star">★</span> '+esc(c.topLabel)+':</b> <span class="tsn">'+esc(c.topNames)+" ("+esc(c.topTries)+")</span></p>":"";
var detail=!data.players?'<p><b>Line-up and scorers:</b> not available right now</p>':c.n>0?ts+'<p><b>Scored:</b> '+(esc(c.scored)||"–")+'</p><p><b>Played ('+c.n+'):</b> '+esc(c.played)+"</p>":'<p><b>Line-up and scorers:</b> to come</p>';
return '<div class="game"><div class="gh"><span class="res '+esc(g.res)+'">'+esc(g.res)+'</span><span class="opp">vs '+esc(g.opp)+'<span class="when">'+esc(g.when)+'</span></span><span class="score">'+esc(g.us)+" – "+esc(g.them)+'</span></div><div class="gd">'+detail+"</div>"+(g.writeup?'<div class="wu"><b>'+(g.writer?esc(g.writer)+"’s write-up":"Write-up")+'</b>'+g.writeup.split("\n").map(function(x){return "<p>"+esc(x)+"</p>"}).join("")+"</div>":"")+"</div>";}).join("")+"</div>";
var rs=rv.map(function(g){return g.status==="Past bye"?{t:"B",w:"bye"}:g.res==="W"?{t:"W",w:"win"}:g.res==="L"?{t:"L",w:"loss"}:{t:"D",w:"draw"}});
showFns.games=carousel(box,rv.length-1,rs);}
["resize","load"].forEach(function(e){window.addEventListener(e,function(){Object.keys(showFns).forEach(function(k){if(showFns[k])showFns[k]()})})});
try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",function(){drawChart()})}catch(e){}
function renderAll(){M=build();setRecord(data.record);renderTable();drawChart();drawUpcoming();drawGames();}
function note(txt){document.getElementById("feedNote").textContent=txt}
function ago(t){var m=Math.round((Date.now()-t)/60000);
if(m<2)return "just now";if(m<60)return m+" min ago";
var h=Math.round(m/60);if(h<48)return h+" h ago";return Math.round(h/24)+" days ago"}
/* warning banner for any tab that couldn't be loaded */
function warn(){var el=document.getElementById("warn"),bad=SRC.filter(function(s){return errs[s.k]});
if(!bad.length){el.hidden=true;el.textContent="";return}
el.textContent="⚠ "+bad.map(function(s){return s.name+" tab: "+errs[s.k]+(data[s.k]?" (showing a saved copy)":"")}).join(" · ")+". Some of this page may be missing or out of date.";el.hidden=false}
function fetchText(u){
var c=new AbortController(),t=setTimeout(function(){c.abort()},10000);
return fetch(u+(u.indexOf("?")>-1?"&":"?")+"_="+Date.now(),{cache:"no-store",signal:c.signal})
.then(function(r){clearTimeout(t);if(!r.ok)throw new Error("http "+r.status);return r.text()},
function(e){clearTimeout(t);throw e})}
var PARSE={games:parseGames,players:parsePlayers,record:parseRecord};
function getSrc(s){var u=s.url();
if(!/^https?:/.test(u))return Promise.resolve({s:s,err:"link not set in app.js"});
return fetchText(u).then(function(t){var rows=parseCSV(t);
/* an error page or the wrong tab won't have these columns */
if(!hasCols(rows,s.need))return {s:s,err:"wrong tab, or the sheet needs updating"};
var d=PARSE[s.k](rows);if(d===null)return {s:s,err:"rows missing"};
return {s:s,d:d}},function(){return {s:s,err:"couldn’t be reached"}})}
function load(){
if(cachedAt)note("Showing results saved "+ago(cachedAt)+", checking for updates…");
Promise.all(SRC.map(getSrc)).then(function(res){
res.forEach(function(r){if(r.err)errs[r.s.k]=r.err;else{delete errs[r.s.k];data[r.s.k]=r.d}});
var s=JSON.stringify(data);
try{if(Object.keys(errs).length<SRC.length)localStorage.setItem(KEY,JSON.stringify({t:Date.now(),d:data}))}catch(e){}
loading=false;warn();
if(s!==shown){shown=s;renderAll()}
cachedAt=0;note("");
})}
try{["boydex-sheet-v4","boydex-sheet-v5","boydex-sheet-v6","boydex-sheet-v7"].forEach(function(k){localStorage.removeItem(k)})}catch(e){}
try{var c=JSON.parse(localStorage.getItem(KEY)||"null");
if(c&&c.d){data={games:c.d.games||null,players:c.d.players||null,record:c.d.record||null};cachedAt=c.t||Date.now();shown=JSON.stringify(data);loading=false}}catch(e){}
renderAll();
load();
