(function(){
var $=function(id){return document.getElementById(id)};
var KG='hba1cpro.glucose.v1', KI='hba1cpro.ir.v1', KL='hba1cpro.lab.v1', mem={};
function load(k){try{var s=localStorage.getItem(k);if(s!==null)return JSON.parse(s)}catch(e){}return mem[k]===undefined?null:mem[k]}
function save(k,v){mem[k]=v;try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
var G=load(KG), I=load(KI), LAB=load(KL)||[];
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function pad(n){return n<10?'0'+n:''+n}
function localInput(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes())}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function fdt(t){return new Date(t).toLocaleString('th-TH',{day:'numeric',month:'short',year:'2-digit',hour:'2-digit',minute:'2-digit'})}
function fd(t){return new Date(t).toLocaleDateString('th-TH',{day:'numeric',month:'short'})}
function r1(x){return (Math.round(x*10)/10).toFixed(1)}
function r2(x){return (Math.round(x*100)/100).toFixed(2)}
function r3(x){return (Math.round(x*1000)/1000).toFixed(3)}

/* ตัวอย่างข้อมูลตอนเปิดครั้งแรก */
if(G===null&&I===null){
  G=[];I=[];var now=Date.now(),seed=7;
  function rnd(){seed=(seed*9301+49297)%233280;return seed/233280}
  var per=[['ตอนเช้า',8,98],['ก่อนอาหาร',12,104],['หลังอาหาร',14,142],['ก่อนนอน',21,118]];
  for(var d=44;d>=0;d--){per.forEach(function(p,k){
    if(rnd()<.35&&k>0)return;
    var t=new Date(now-d*864e5);t.setHours(p[1],Math.floor(rnd()*50),0,0);
    if(t.getTime()>now)return;
    G.push({id:uid(),t:t.getTime(),g:Math.round(p[2]+(rnd()-.5)*28-d*.15),p:p[0],n:'',s:1})})}
  [[60,92,7.8,118],[30,96,9.6,132],[3,99,11.2,146]].forEach(function(x){
    var gi=x[1],ii=x[2],tg=x[3];
    I.push(mkIR(now-x[0]*864e5,gi,ii,tg,1))});
  save(KG,G);save(KI,I);
}
G=G||[];I=I||[];

function mkIR(t,g,i,tg,s){
  var o={id:uid(),t:t,g:g,i:i,tg:tg||null,homa:g*i/405,q:1/(Math.log10(i)+Math.log10(g)),tyg:tg?Math.log(tg*g/2):null};
  if(s)o.s=1;return o}
function homaC(v){return v<2?['ปกติ','good']:v<3?['เริ่มดื้อ','warn']:['ดื้อชัดเจน','crit']}
function qC(v){return v>0.45?['ปกติ','good']:v>=0.35?['เฝ้าระวัง','warn']:['ดื้อชัดเจน','crit']}
function tC(v){return v<8.5?['ปกติ','good']:v<9?['เฝ้าระวัง','warn']:['ดื้อชัดเจน','crit']}
function pill(c){return '<span class="pill '+c[1]+'">'+c[0]+'</span>'}
function hbC(h){return h<5.7?['ปกติ','good']:h<6.5?['เสี่ยงเบาหวาน','warn']:['ช่วงเบาหวาน','crit']}
function gC(g){return g<100?['ปกติ','good']:g<126?['เฝ้าระวัง','warn']:['สูง','crit']}

/* คำนวณสถิติ 90 วัน */
function meanOf(a){var s=0;a.forEach(function(x){s+=x.g});return s/a.length}
/* ปรับค่าตามผลแล็บ: ส่วนต่างระหว่าง eAG ของแล็บ กับค่าเฉลี่ยน้ำตาลที่บันทึก 90 วันก่อนวันตรวจ
   ใช้ผลแล็บล่าสุดไม่เกิน 3 ครั้ง ต้องมีบันทึกอย่างน้อย 5 ครั้งในช่วงนั้น */
function calib(){
  var offs=[];
  sorted(LAB).forEach(function(l){
    var a=G.filter(function(x){return x.t<=l.t+864e5&&x.t>l.t-90*864e5});
    if(a.length>=5){var m=meanOf(a);offs.push({off:28.7*l.v-46.7-m,n:a.length,mean:m,lab:l})}});
  if(!offs.length)return null;
  var use=offs.slice(-3),s=0;use.forEach(function(o){s+=o.off});
  return{off:s/use.length,k:use.length,last:use[use.length-1]}}
function stats(){
  var from=Date.now()-90*864e5,a=G.filter(function(x){return x.t>=from});
  if(!a.length)return{n:0};
  var m=0;a.forEach(function(x){if(x.g>m)m=x.g});
  var avg=meanOf(a),raw=(avg+46.7)/28.7,cal=calib();
  var post=a.filter(function(x){return x.p==='หลังอาหาร'}).length;
  return{n:a.length,avg:avg,raw:raw,cal:cal,post:post,hb:cal?(avg+cal.off+46.7)/28.7:raw,max:m,list:a}}

function lineChart(pts,o){
  if(pts.length<2)return '<div class="empty">ต้องมีอย่างน้อย 2 รายการจึงจะแสดงกราฟ</div>';
  var W=640,H=230,L=40,R=14,T=14,B=28,pw=W-L-R,ph=H-T-B;
  var t0=pts[0].t,t1=pts[pts.length-1].t,lo=o.min,hi=o.max;
  pts.forEach(function(p){if(p.y<lo)lo=p.y;if(p.y>hi)hi=p.y});
  (o.refs||[]).forEach(function(r){if(r.y<lo)lo=r.y;if(r.y>hi)hi=r.y});
  var step=o.step;lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step;
  function X(t){return L+(t1===t0?0:(t-t0)/(t1-t0))*pw}
  function Y(v){return T+ph-(v-lo)/(hi-lo)*ph}
  var s='<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(o.label)+'">';
  var n=4;for(var k=0;k<=n;k++){var v=lo+(hi-lo)*k/n,y=Y(v);
    s+='<line class="gl" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text x="'+(L-6)+'" y="'+(y+4)+'" text-anchor="end">'+(o.dec?v.toFixed(o.dec):Math.round(v))+'</text>'}
  (o.refs||[]).forEach(function(r){var y=Y(r.y);
    s+='<line class="ref" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text x="'+(W-R)+'" y="'+(y-4)+'" text-anchor="end">'+esc(r.l)+'</text>'});
  var d=pts.map(function(p,i){return (i?'L':'M')+X(p.t).toFixed(1)+' '+Y(p.y).toFixed(1)}).join(' ');
  s+='<path class="ln" d="'+d+'"/>';
  pts.forEach(function(p,i){if(pts.length<=60&&i<pts.length-1)s+='<circle class="dot" r="2.6" cx="'+X(p.t).toFixed(1)+'" cy="'+Y(p.y).toFixed(1)+'"/>'});
  var lp=pts[pts.length-1];
  s+='<circle class="last" r="5" cx="'+X(lp.t).toFixed(1)+'" cy="'+Y(lp.y).toFixed(1)+'"/>';
  s+='<text x="'+L+'" y="'+(H-8)+'">'+fd(t0)+'</text><text x="'+(W-R)+'" y="'+(H-8)+'" text-anchor="end">'+fd(t1)+'</text></svg>';
  return s}

function sorted(a){return a.slice().sort(function(x,y){return x.t-y.t})}

function renderHome(){
  var s=stats();
  $('sCnt').textContent=s.n;
  $('sHb').textContent=s.n?r1(s.hb):'—';
  $('sHbL').textContent=s.cal?'HbA1c ปรับตามแล็บ':'HbA1c โดยประมาณ';
  $('sHbU').textContent=s.cal?'% (ค่าดิบ '+r1(s.raw)+'%)':'% (จากค่าเฉลี่ย 90 วัน)';
  var nt='';
  if(s.n&&s.cal){nt='ปรับตามผลแล็บ '+r1(s.cal.last.lab.v)+'% เมื่อ '+fd(s.cal.last.lab.t)+': ค่าเฉลี่ยที่บันทึกต่ำกว่าค่าที่แล็บบอก '+Math.round(s.cal.off)+' mg/dL จึงบวกส่วนต่างนี้เข้าไปทุกครั้งที่คำนวณ ('+s.cal.k+' ผลแล็บ) ใช้ได้เมื่อวิธีเจาะยังเหมือนเดิม ถ้าเริ่มเจาะหลังอาหารมากขึ้นให้บันทึกผลแล็บใหม่ปรับอีกครั้ง'}
  else if(s.n){nt='ค่านี้คำนวณจากค่าเฉลี่ยที่เจาะเท่านั้น'+(s.post===0?' และบันทึกไว้เป็นช่วงก่อนอาหารทั้งหมด จึงมักต่ำกว่า HbA1c ที่แล็บตรวจจริง เพราะ HbA1c รวมน้ำตาลหลังอาหารด้วย':'')+' เพิ่มผลแล็บในแท็บ “บันทึกน้ำตาล” เพื่อให้แอปปรับค่าให้ใกล้เคียงของคุณ'}
  $('calNote').hidden=!nt;$('calNote').textContent=nt;
  $('sAvg').textContent=s.n?Math.round(s.avg):'—';
  $('sMax').textContent=s.n?s.max:'—';
  var pts=s.n?sorted(s.list).map(function(x){return{t:x.t,y:x.g}}):[];
  $('chartG').innerHTML=lineChart(pts,{min:70,max:180,step:30,label:'กราฟระดับน้ำตาล 90 วัน',refs:[{y:180,l:'180'},{y:70,l:'70'}]});
  /* ตามช่วงเวลา */
  if(!s.n){$('periods').innerHTML='<div class="empty">ยังไม่มีข้อมูล</div>'}
  else{var m={};s.list.forEach(function(x){(m[x.p]=m[x.p]||[]).push(x.g)});
    var h='<table><tr><th>ช่วงเวลา</th><th>จำนวน</th><th>เฉลี่ย</th><th>ต่ำสุด</th><th>สูงสุด</th><th>สถานะเฉลี่ย</th></tr>';
    Object.keys(m).forEach(function(k){var a=m[k],sum=0;a.forEach(function(v){sum+=v});var av=sum/a.length;
      h+='<tr><td>'+esc(k)+'</td><td>'+a.length+'</td><td>'+Math.round(av)+'</td><td>'+Math.min.apply(null,a)+'</td><td>'+Math.max.apply(null,a)+'</td><td>'+(k==='หลังอาหาร'?'':pill(gC(av)))+'</td></tr>'});
    $('periods').innerHTML=h+'</table>'}
  /* IR ล่าสุด + เชื่อม HbA1c */
  var li=sorted(I).pop(),h2='';
  if(!li){h2='<div class="empty">ยังไม่มีผลดื้ออินซูลิน</div><div class="row" style="justify-content:center"><button class="btn small" data-go="ir">ไปคำนวณ</button></div>'}
  else{var hc=homaC(li.homa);
    h2='<div class="res" style="margin-top:0"><div><div class="k">HOMA-IR</div><div class="n">'+r2(li.homa)+'</div>'+pill(hc)+'</div><div><div class="k">QUICKI</div><div class="n">'+r3(li.q)+'</div>'+pill(qC(li.q))+'</div>'+(li.tyg!=null?'<div><div class="k">TyG</div><div class="n">'+r2(li.tyg)+'</div>'+pill(tC(li.tyg))+'</div>':'')+'</div>'
    +'<p class="hint">คำนวณเมื่อ '+fdt(li.t)+'</p>'
    +'<div class="insight">'+combo(li,s)+'</div>'
    +'<div class="row"><button class="btn small ghost" data-go="ir">คำนวณครั้งใหม่</button></div>'}
  $('homeIR').innerHTML=h2}

function combo(li,s){
  var hr=li.homa>=2,hb=s.n&&s.hb>=5.7,t='';
  if(s.n)t+='HbA1c โดยประมาณ '+r1(s.hb)+'% ('+hbC(s.hb)[0]+') ร่วมกับ HOMA-IR '+r2(li.homa)+' ('+homaC(li.homa)[0]+'). ';
  if(hr&&hb)t+='ทั้งสองตัวชี้วัดอยู่นอกช่วงปกติ ควรนำบันทึกนี้ไปปรึกษาแพทย์เพื่อตรวจ HbA1c ในห้องปฏิบัติการ';
  else if(hr)t+='ดัชนีดื้ออินซูลินสูงกว่าปกติแม้น้ำตาลเฉลี่ยยังไม่สูง ควรติดตามต่อเนื่องและปรึกษาแพทย์';
  else if(hb)t+='น้ำตาลเฉลี่ยสูงกว่าปกติ ควรปรึกษาแพทย์ ดัชนีดื้ออินซูลินยังอยู่ในเกณฑ์ปกติ';
  else t+='ทั้งสองตัวชี้วัดอยู่ในเกณฑ์ปกติ ติดตามต่อเนื่องตามปกติ';
  return t}

function renderGTable(){
  var a=sorted(G).reverse();
  if(!a.length){$('gTable').innerHTML='<div class="empty">ยังไม่มีบันทึก</div>';return}
  var h='<table><tr><th>วันที่/เวลา</th><th>น้ำตาล</th><th>ช่วงเวลา</th><th>หมายเหตุ</th><th>จัดการ</th></tr>';
  a.slice(0,200).forEach(function(x){
    h+='<tr><td>'+fdt(x.t)+(x.s?' <span class="pill warn">ตัวอย่าง</span>':'')+'</td><td>'+x.g+' '+pill(gC(x.g))+'</td><td>'+esc(x.p)+'</td><td class="note">'+esc(x.n)+'</td><td>'
      +(x.p==='ตอนเช้า'?'<button class="btn small ghost" data-ir="'+x.id+'">คำนวณ IR</button> ':'')
      +'<button class="btn small danger" data-delg="'+x.id+'">ลบ</button></td></tr>'});
  $('gTable').innerHTML=h+'</table>'}

function renderIR(){
  var a=sorted(I);
  $('chartI').innerHTML=lineChart(a.map(function(x){return{t:x.t,y:x.homa}}),{min:0,max:3.5,step:1,dec:1,label:'กราฟ HOMA-IR',refs:[{y:2,l:'2.0'}]});
  if(!a.length){$('iTable').innerHTML='<div class="empty">ยังไม่มีผลที่บันทึก</div>';return}
  var h='<table><tr><th>วันที่</th><th>น้ำตาล</th><th>อินซูลิน</th><th>TG</th><th>HOMA-IR</th><th>QUICKI</th><th>TyG</th><th></th></tr>';
  a.reverse().forEach(function(x){
    h+='<tr><td>'+fdt(x.t)+(x.s?' <span class="pill warn">ตัวอย่าง</span>':'')+'</td><td>'+x.g+'</td><td>'+x.i+'</td><td>'+(x.tg||'—')+'</td><td>'+r2(x.homa)+' '+pill(homaC(x.homa))+'</td><td>'+r3(x.q)+'</td><td>'+(x.tyg!=null?r2(x.tyg):'—')+'</td><td><button class="btn small danger" data-deli="'+x.id+'">ลบ</button></td></tr>'});
  $('iTable').innerHTML=h+'</table>'}

/* เครื่องคำนวณสด */
var cur=null;
function calc(){
  var g=parseFloat($('iG').value),i=parseFloat($('iI').value),tg=parseFloat($('iTG').value);
  if(!(g>0)||!(i>0)){cur=null;$('iRes').innerHTML='<p class="hint">กรอกน้ำตาลและอินซูลินขณะอดอาหารเพื่อดูผล</p>';return}
  cur={g:g,i:i,tg:tg>0?tg:null};
  var homa=g*i/405,q=1/(Math.log10(i)+Math.log10(g)),tyg=cur.tg?Math.log(cur.tg*g/2):null;
  cur.homa=homa;cur.q=q;cur.tyg=tyg;
  $('iRes').innerHTML='<div class="res"><div><div class="k">HOMA-IR</div><div class="n">'+r2(homa)+'</div>'+pill(homaC(homa))+'</div><div><div class="k">QUICKI</div><div class="n">'+r3(q)+'</div>'+pill(qC(q))+'</div>'
    +(tyg!=null?'<div><div class="k">TyG index</div><div class="n">'+r2(tyg)+'</div>'+pill(tC(tyg))+'</div>':'<div><div class="k">TyG index</div><div class="n">—</div><span class="hint">ใส่ไตรกลีเซอไรด์เพื่อคำนวณ</span></div>')+'</div>'
    +'<div class="insight">'+combo({homa:homa},stats())+'</div>'}

function pull(){
  var m=sorted(G).filter(function(x){return x.p==='ตอนเช้า'}).pop();
  if(m){$('iG').value=m.g;$('iSrc').textContent='น้ำตาลดึงจากบันทึกตอนเช้า '+fdt(m.t)+' แก้ไขได้'}
  else $('iSrc').textContent='ยังไม่มีบันทึกตอนเช้า กรอกค่าน้ำตาลขณะอดอาหารเอง';
  calc()}

/* รายงาน */
function reportText(){
  var s=stats(),li=sorted(I).pop(),L=[];
  L.push('รายงาน HbA1c Tracker Pro · '+new Date().toLocaleDateString('th-TH',{day:'numeric',month:'long',year:'numeric'}));
  if(s.n){L.push('ช่วง 90 วัน: บันทึก '+s.n+' ครั้ง, น้ำตาลเฉลี่ย '+Math.round(s.avg)+' mg/dL, สูงสุด '+s.max+' mg/dL');
    L.push('HbA1c โดยประมาณ '+r1(s.hb)+'% ('+hbC(s.hb)[0]+') เป็นค่าประมาณ ไม่ใช่ผลแล็บ'+(s.cal?' (ปรับตามผลแล็บ '+r1(s.cal.last.lab.v)+'%, ค่าดิบ '+r1(s.raw)+'%)':''))}
  else L.push('ยังไม่มีบันทึกน้ำตาลในช่วง 90 วัน');
  if(li){L.push('ดื้ออินซูลินล่าสุด ('+fdt(li.t)+'): น้ำตาลอดอาหาร '+li.g+', อินซูลิน '+li.i+(li.tg?', TG '+li.tg:''));
    L.push('HOMA-IR '+r2(li.homa)+' ('+homaC(li.homa)[0]+'), QUICKI '+r3(li.q)+' ('+qC(li.q)[0]+')'+(li.tyg!=null?', TyG '+r2(li.tyg)+' ('+tC(li.tyg)[0]+')':''));
    L.push('ข้อสังเกตรวม: '+combo(li,s))}
  else L.push('ยังไม่มีผลดื้ออินซูลิน');
  return L.join('\n')}
function renderReport(){
  $('report').innerHTML='<pre style="white-space:pre-wrap;font:inherit;margin:0">'+esc(reportText())+'</pre>'}
function csvText(){
  var L=['datetime,glucose_mgdl,period,note'];
  sorted(G).forEach(function(x){L.push([new Date(x.t).toISOString(),x.g,x.p,'"'+String(x.n||'').replace(/"/g,'""')+'"'].join(','))});
  L.push('');L.push('datetime,fasting_glucose,fasting_insulin,triglycerides,homa_ir,quicki,tyg');
  sorted(I).forEach(function(x){L.push([new Date(x.t).toISOString(),x.g,x.i,x.tg||'',r2(x.homa),r3(x.q),x.tyg!=null?r2(x.tyg):''].join(','))});
  L.push('');L.push('lab_date,lab_hba1c');
  sorted(LAB).forEach(function(x){L.push(new Date(x.t).toISOString()+','+x.v)});
  return L.join('\n')}
function copy(txt,msgEl,ok){
  var box=$('csvBox');
  function fb(){box.hidden=false;box.value=txt;box.focus();box.select();msgEl.textContent='เลือกข้อความให้แล้ว กดคัดลอกด้วยแป้นพิมพ์หรือเมนูของเครื่อง'}
  try{navigator.clipboard.writeText(txt).then(function(){box.hidden=true;msgEl.textContent=ok},fb)}catch(e){fb()}}

function renderLab(){
  var a=sorted(LAB).reverse();
  if(!a.length){$('lTable').innerHTML='<div class="empty">ยังไม่มีผลแล็บ</div>';return}
  var h='<table><tr><th>วันที่ตรวจ</th><th>HbA1c แล็บ</th><th>eAG</th><th></th></tr>';
  a.forEach(function(x){h+='<tr><td>'+fd(x.t)+' '+new Date(x.t).getFullYear()+'</td><td>'+r2(x.v)+'%</td><td>'+Math.round(28.7*x.v-46.7)+' mg/dL</td><td><button class="btn small danger" data-dell="'+x.id+'">ลบ</button></td></tr>'});
  $('lTable').innerHTML=h+'</table>'}
function sampleBar(){$('sampleBar').hidden=!(G.concat(I).some(function(x){return x.s}))}
function renderAll(){renderHome();renderLab();renderGTable();renderIR();renderReport();sampleBar()}

/* แท็บ */
function go(tab){
  document.querySelectorAll('nav button').forEach(function(b){b.setAttribute('aria-selected',b.dataset.tab===tab)});
  ['home','log','ir','hist'].forEach(function(t){$('tab-'+t).hidden=t!==tab});
  if(tab==='ir'&&!$('iG').value)pull();
  window.scrollTo(0,0)}
document.querySelector('nav').addEventListener('click',function(e){var b=e.target.closest('button');if(b)go(b.dataset.tab)});
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-go]');if(b){go(b.dataset.go);return}
  b=e.target.closest('[data-delg]');if(b){G=G.filter(function(x){return x.id!==b.dataset.delg});save(KG,G);renderAll();return}
  b=e.target.closest('[data-dell]');if(b){LAB=LAB.filter(function(x){return x.id!==b.dataset.dell});save(KL,LAB);renderAll();return}
  b=e.target.closest('[data-deli]');if(b){I=I.filter(function(x){return x.id!==b.dataset.deli});save(KI,I);renderAll();return}
  b=e.target.closest('[data-ir]');if(b){var x=G.filter(function(z){return z.id===b.dataset.ir})[0];if(x){$('iG').value=x.g;$('iSrc').textContent='น้ำตาลดึงจากบันทึก '+fdt(x.t);go('ir');calc()}}});

/* ฟอร์มน้ำตาล */
$('gT').value=localInput(new Date());$('iT').value=localInput(new Date());
$('gSave').onclick=function(){
  var v=parseFloat($('gV').value),t=new Date($('gT').value).getTime();
  if(!(v>=20&&v<=800)){$('gMsg').textContent='กรอกค่าน้ำตาลระหว่าง 20 ถึง 800 mg/dL';return}
  if(isNaN(t))t=Date.now();
  G.push({id:uid(),t:t,g:Math.round(v),p:$('gP').value,n:$('gN').value.trim()});save(KG,G);
  $('gV').value='';$('gN').value='';$('gT').value=localInput(new Date());
  $('gMsg').textContent='บันทึกแล้ว';renderAll()};
$('gV').addEventListener('keydown',function(e){if(e.key==='Enter')$('gSave').click()});

/* ฟอร์มดื้ออินซูลิน */
['iG','iI','iTG'].forEach(function(k){$(k).addEventListener('input',calc)});
$('iPull').onclick=pull;
$('iClear').onclick=function(){['iG','iI','iTG'].forEach(function(k){$(k).value=''});$('iMsg').textContent='';calc()};
$('iSave').onclick=function(){
  if(!cur){$('iMsg').textContent='กรอกน้ำตาลและอินซูลินก่อนบันทึก';return}
  var t=new Date($('iT').value).getTime();if(isNaN(t))t=Date.now();
  I.push(mkIR(t,cur.g,cur.i,cur.tg));save(KI,I);$('iMsg').textContent='บันทึกผลแล้ว';renderAll()};

/* รายงานและลบ */
$('copyRep').onclick=function(){copy(reportText(),$('rMsg'),'คัดลอกรายงานแล้ว')};
$('copyCsv').onclick=function(){copy(csvText(),$('rMsg'),'คัดลอก CSV แล้ว วางลง Excel หรือ Google Sheets ได้')};
$('wipe').onclick=function(){$('wipeAsk').hidden=false};
$('wipeNo').onclick=function(){$('wipeAsk').hidden=true};
$('wipeYes').onclick=function(){G=[];I=[];LAB=[];save(KG,G);save(KI,I);save(KL,LAB);$('wipeAsk').hidden=true;renderAll();$('rMsg').textContent='ลบข้อมูลทั้งหมดแล้ว'};
$('clearSample').onclick=function(){G=G.filter(function(x){return !x.s});I=I.filter(function(x){return !x.s});save(KG,G);save(KI,I);$('iG').value='';renderAll();calc()};

/* ผลแล็บ HbA1c */
var today=new Date();$('lD').value=today.getFullYear()+'-'+pad(today.getMonth()+1)+'-'+pad(today.getDate());
$('lSave').onclick=function(){
  var v=parseFloat($('lV').value),t=new Date($('lD').value+'T12:00:00').getTime();
  if(!(v>=3&&v<=20)){$('lMsg').textContent='กรอก HbA1c ระหว่าง 3 ถึง 20 %';return}
  if(isNaN(t)){$('lMsg').textContent='เลือกวันที่ตรวจ';return}
  LAB.push({id:uid(),t:t,v:v});save(KL,LAB);$('lV').value='';renderAll();
  var c=calib();$('lMsg').textContent=c?'บันทึกแล้ว แอปปรับค่าให้ใกล้ผลแล็บแล้ว':'บันทึกแล้ว แต่ยังปรับค่าไม่ได้ เพราะมีบันทึกน้ำตาลไม่ถึง 5 ครั้งในช่วง 90 วันก่อนวันตรวจ'};

/* นำเข้า CSV จากแอป HbA1c Tracker เดิม: "วันที่/เวลา","น้ำตาล mg/dL","ช่วงเวลา","หมายเหตุ" */
function parseThaiDate(s){
  var m=/^\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})[ T]+(\d{1,2}):(\d{2})/.exec(s);
  if(m){var y=+m[3];if(y<100)y+=1957;else if(y>2400)y-=543;return new Date(y,+m[2]-1,+m[1],+m[4],+m[5]).getTime()}
  var d=new Date(s);return isNaN(d)?NaN:d.getTime()}
function splitCsv(line){var o=[],c='',q=false;for(var i=0;i<line.length;i++){var ch=line[i];
  if(ch==='"'){if(q&&line[i+1]==='"'){c+='"';i++}else q=!q}else if(ch===','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o}
$('impFile').addEventListener('change',function(e){
  var f=e.target.files[0];if(!f)return;
  var rd=new FileReader();
  rd.onload=function(){
    var lines=String(rd.result).replace(/^\uFEFF/,'').split(/\r?\n/),add=0,skip=0,seen={};
    G.forEach(function(x){seen[x.t+'_'+x.g]=1});
    lines.forEach(function(ln,i){
      if(!ln.trim()||i===0&&!/^\s*"?\d/.test(ln))return;
      var c=splitCsv(ln),t=parseThaiDate(c[0]),g=parseFloat(c[1]);
      if(isNaN(t)||!(g>=20&&g<=800)){skip++;return}
      if(seen[t+'_'+Math.round(g)]){skip++;return}
      seen[t+'_'+Math.round(g)]=1;
      G.push({id:uid(),t:t,g:Math.round(g),p:c[2]||'อื่น ๆ',n:(c[3]||'').trim()});add++});
    save(KG,G);$('impFile').value='';renderAll();
    $('impMsg').textContent='นำเข้า '+add+' รายการ'+(skip?' ข้ามที่ซ้ำหรืออ่านไม่ได้ '+skip+' รายการ':'')};
  rd.readAsText(f)});

renderAll();calc();
})();
