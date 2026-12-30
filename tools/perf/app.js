(function(){
"use strict";
const $=s=>document.querySelector(s);
const esc=v=>String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const today=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())};
const num=n=>Math.round(n||0).toLocaleString("ko-KR");
const won=n=>num(n)+"원";
const short=n=>n>=1e8?(n/1e8).toFixed(1).replace(/\.0$/,"")+"억":num(n/1e4)+"만";
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const digits=v=>Number(String(v==null?"":v).replace(/[^\d]/g,""));
const INS=["메트라이프생명","한화생명","신한라이프","KB라이프","KDB생명"];
const INS_LIST={"생명보험":["교보생명","동양생명","메트라이프생명","미래에셋생명","삼성생명","신한라이프","푸본현대생명","한화생명","DB생명","iM라이프","KB라이프","KDB생명","NH농협생명"],
"손해보험":["라이나손해보험","롯데손해보험","메리츠화재","삼성화재","하나손해보험","한화손해보험","현대해상","흥국화재","AIG손해보험","AXA손해보험","DB손해보험","KB손해보험","NH농협손해보험"]};
const INS_ALIAS={"신한생명":"신한라이프","신한라이프생명":"신한라이프","KB생명":"KB라이프","KB라이프생명":"KB라이프","푸르덴셜생명":"KB라이프","농협생명":"NH농협생명","농협손해보험":"NH농협손해보험","농협손보":"NH농협손해보험","NH농협손보":"NH농협손해보험","아이엠라이프":"iM라이프","아이엠라이프생명":"iM라이프","메트라이프":"메트라이프생명","iM라이프생명":"iM라이프","DGB생명":"iM라이프","삼성화재해상":"삼성화재","메리츠화재해상":"메리츠화재","현대해상화재":"현대해상","DB손보":"DB손해보험","KB손보":"KB손해보험","한화손보":"한화손해보험","롯데손보":"롯데손해보험","흥국화재해상":"흥국화재","하나손보":"하나손해보험"};
function insNorm(v){const k=String(v||"").replace(/\s+/g,"").replace(/\(주\)|주식회사/g,"");if(!k)return"";const all=INS_LIST["생명보험"].concat(INS_LIST["손해보험"]),lo=k.toLowerCase();const hit=all.find(x=>x.toLowerCase()===lo);if(hit)return hit;const ak=Object.keys(INS_ALIAS).find(x=>x.toLowerCase()===lo);return ak?INS_ALIAS[ak]:null}
function insType(v){return INS_LIST["생명보험"].includes(v)?"생명보험":INS_LIST["손해보험"].includes(v)?"손해보험":""}
function fillInsurer(type,val){const el=$("#c-insurer"),list=INS_LIST[type]||[];let h='<option value="">'+(type?type+"사 선택":"먼저 구분을 고르세요")+"</option>"+list.map(x=>'<option>'+esc(x)+"</option>").join("");if(val&&!list.includes(val))h+='<option value="'+esc(val)+'">'+esc(val)+" (기존 입력값)</option>";el.innerHTML=h;el.disabled=!type&&!val;el.value=val||""}
function setInsurer(v){const n=insNorm(v),val=n||v||"",t=insType(val);$("#c-instype").value=t;fillInsurer(t,val)}
const COLS=["members","contracts","lapses","goals","forecasts"];
const DEMO=!!window.PERF_DEMO,API_URL=window.PERF_API_URL||""; // 예시 화면은 저장하지 않는다, 실제 화면은 구글 시트(Apps Script)에 저장한다

const S={forecasts:[],fView:"list",fDay:null,fcReady:true,viewWrite:[],brOpen:{},codeType:null,codeCo:null,members:[],contracts:[],lapses:[],goals:[],got:{},db:null,dl:null,conn:"loading",canWrite:true,
  view:"monthly",month:today().slice(0,7),filter:"전체",sel:null,selYear:"전체",lapseYear:"전체",showLeft:false,confirm:null,
  mode:"c",editId:null,editM:null,treeX:null,paste:[],branch:null,pasteKind:"contracts"};
const VIEWS=["monthly","org","lapse","forecast"];
try{const v=localStorage.getItem("perf.view");if(VIEWS.indexOf(v)>=0)S.view=v}catch(e){}
if(VIEWS.indexOf(location.hash.slice(1))>=0)S.view=location.hash.slice(1);

/* ---------- 계산 ---------- */
const byId=id=>S.members.find(m=>m.id===id);
const nameOf=id=>{const m=byId(id);return m?m.name:"(삭제된 구성원)"};
const isY=c=>c.status==="Y"||c.status==="승인";
const approved=list=>list.filter(isY);
const sum=list=>list.reduce((a,c)=>a+(Number(c.amount)||0),0);
const inMonth=(m,month)=>(!m.joinDate||m.joinDate<=month+"-31")&&(!m.leftDate||m.leftDate>=month+"-01");
const hasLeft=m=>!!m.leftDate&&m.leftDate<=today();
const isHead=m=>/지점장/.test(m.role||"");
function branchOf(m){for(let x=m,g=0;x&&g<50;g++){if(isHead(x))return x.id;x=x.parentId?byId(x.parentId):null}return ""}
function branchName(id){const h=id&&byId(id);return h?(h.branch||h.name+" 지점"):"본부 직속"}
const counted=month=>S.members.filter(m=>m.countIn!==false&&inMonth(m,month)); // 대표를 뺀 위촉 인원
function sortedMembers(){return S.members.slice().sort((a,b)=>(a.order||0)-(b.order||0)||String(a.joinDate||"").localeCompare(String(b.joinDate||""))||a.name.localeCompare(b.name,"ko"))}
function yearBars(list,year){const v=Array(12).fill(0);approved(list).forEach(c=>{if(c.date&&c.date.slice(0,4)===String(year))v[Number(c.date.slice(5,7))-1]+=Number(c.amount)||0});return v}
const lapsedSet=()=>new Set(S.lapses.filter(l=>l.policyNo&&l.state!=="부활").map(l=>l.policyNo));
const per=(a,b)=>b?won(a/b):"0원";
const w=()=>S.canWrite&&!!S.db&&S.conn==="ok";
const wf=()=>!!S.db&&S.conn==="ok"&&S.fcReady&&(S.canWrite||S.viewWrite.indexOf("forecasts")>=0); // 예상 계약은 지점장(열람용)도 고칠 수 있다

/* ---------- 화면 조각 ---------- */
function bars(vals,selIdx,act){
  const max=Math.max.apply(null,vals.concat([1]));
  return '<div class="bars">'+vals.map((v,i)=>{
    const tag=act?"button":"div";
    return "<"+tag+' class="bar'+(i===selIdx?" on":"")+'"'+(act?' type="button" data-act="'+act+'" data-m="'+(i+1)+'"':"")+' title="'+(i+1)+"월 "+won(v)+'"><span class="bv">'+(v?short(v):"")+'</span><span class="bt"><span class="bf" style="height:'+Math.round(v/max*100)+'%"></span></span><span class="bl">'+(i+1)+"월</span></"+tag+">";
  }).join("")+"</div>";
}
function entryBar(t,d,btns){return w()?'<div class="entry"><div><b>'+t+"</b><span>"+d+'</span></div><div class="chips">'+btns+"</div></div>":""}
function memberLink(id){return '<button class="link" type="button" data-act="open-member" data-id="'+esc(id)+'">'+esc(nameOf(id))+"</button>"}
function delBtn(kind,id){return S.confirm===kind+":"+id?'<button class="btn sm danger solid" type="button" data-act="del-yes" data-k="'+kind+'" data-id="'+esc(id)+'">정말 삭제</button>':'<button class="btn sm danger" type="button" data-act="del" data-k="'+kind+'" data-id="'+esc(id)+'">삭제</button>'}
function contractTable(list,empty){
  const ed=w(),ls=lapsedSet();
  let h='<div class="tw"><table><thead><tr><th>계약날짜</th><th>설계사명</th><th>계약자명</th><th>피보험자</th><th>증번</th><th class="n">금액</th><th>보험사</th><th>상품명</th><th>승인여부</th>'+(ed?"<th></th>":"")+"</tr></thead><tbody>";
  if(!list.length)h+='<tr><td class="empty" colspan="'+(ed?10:9)+'">'+esc(empty)+"</td></tr>";
  list.forEach(c=>{
    const lp=c.policyNo&&ls.has(c.policyNo);
    h+="<tr><td>"+esc(c.date)+"</td><td>"+memberLink(c.memberId)+"</td><td>"+esc(c.contractor)+"</td><td>"+esc(c.insured)+"</td><td>"+esc(c.policyNo)+(lp?' <span class="pill no">실효</span>':"")+'</td><td class="n">'+won(c.amount)+"</td><td>"+esc(c.insurer)+"</td><td>"+esc(c.product)+'</td><td><span class="pill '+(isY(c)?"ok":"wait")+'">'+(isY(c)?"Y":"N")+"</span></td>";
    if(ed)h+='<td><div class="acts"><button class="btn sm" type="button" data-act="edit-c" data-id="'+esc(c.id)+'">수정</button>'+delBtn("contracts",c.id)+(lp?"":'<button class="btn sm" type="button" data-act="to-lapse" data-id="'+esc(c.id)+'">실효 등록</button>')+"</div></td>";
    h+="</tr>";
  });
  h+="</tbody>";
  if(list.length){const ap=approved(list);h+='<tfoot><tr><td colspan="5">합계 '+list.length+"건 (승인 Y "+ap.length+'건)</td><td class="n">'+won(sum(ap))+'</td><td colspan="'+(ed?4:3)+'">승인 Y 기준 | 전체 입력 '+won(sum(list))+"</td></tr></tfoot>"}
  return h+"</table></div>";
}
function lapseTable(list,empty){
  const ed=w();
  let h='<div class="tw"><table><thead><tr><th>실효일</th><th>설계사명</th><th>계약자명</th><th>피보험자</th><th>증번</th><th class="n">금액</th><th>보험사</th><th>상품명</th><th>상태</th><th>메모</th>'+(ed?"<th></th>":"")+"</tr></thead><tbody>";
  if(!list.length)h+='<tr><td class="empty" colspan="'+(ed?11:10)+'">'+esc(empty)+"</td></tr>";
  list.forEach(c=>{
    h+="<tr><td>"+esc(c.date)+"</td><td>"+memberLink(c.memberId)+"</td><td>"+esc(c.contractor)+"</td><td>"+esc(c.insured)+"</td><td>"+esc(c.policyNo)+'</td><td class="n">'+won(c.amount)+"</td><td>"+esc(c.insurer)+"</td><td>"+esc(c.product)+'</td><td><span class="pill '+(c.state==="부활"?"ok":"no")+'">'+esc(c.state||"실효")+"</span></td><td>"+esc(c.memo)+"</td>";
    if(ed)h+='<td><div class="acts"><button class="btn sm" type="button" data-act="edit-l" data-id="'+esc(c.id)+'">수정</button>'+delBtn("lapses",c.id)+"</div></td>";
    h+="</tr>";
  });
  h+="</tbody>";
  if(list.length){const live=list.filter(l=>l.state!=="부활");h+='<tfoot><tr><td colspan="5">실효 '+live.length+"건, 부활 "+(list.length-live.length)+'건</td><td class="n">'+won(sum(live))+'</td><td colspan="'+(ed?5:4)+'">부활 건 제외 금액</td></tr></tfoot>'}
  return h+"</table></div>";
}
function rankCard(title,rows,total,link){
  const mx=Math.max.apply(null,rows.map(r=>r.amt).concat([1]));
  let h='<section class="card"><div class="hd"><h2>'+title+'</h2><p>승인 Y 기준</p></div><div class="tw"><table class="narrow"><thead><tr><th>'+(link?"설계사명":"보험사")+'</th><th class="n">건수</th><th class="n">금액</th><th>비중</th></tr></thead><tbody>';
  if(!rows.length)h+='<tr><td class="empty" colspan="4">집계할 내용이 없습니다</td></tr>';
  rows.forEach(r=>{h+="<tr><td>"+(link?memberLink(r.key):esc(r.key))+'</td><td class="n">'+r.cnt+'</td><td class="n">'+won(r.amt)+'</td><td><div class="share"><i style="width:'+Math.round(r.amt/mx*80)+'px"></i><span>'+(total?Math.round(r.amt/total*100):0)+"%</span></div></td></tr>"});
  return h+"</tbody></table></div></section>";
}

function viewMonthly(){
  const y=Number(S.month.slice(0,4)),mo=Number(S.month.slice(5,7));
  const all=S.contracts.filter(c=>c.date&&c.date.slice(0,7)===S.month).sort((a,b)=>a.date.localeCompare(b.date));
  const ap=approved(all),no=all.filter(c=>!isY(c));
  const total=sum(ap),people=counted(S.month),ids=new Set(people.map(m=>m.id));
  const activeIds=new Set(ap.map(c=>c.memberId).filter(id=>ids.has(id))),hc=people.length,ac=activeIds.size;
  const shown=S.filter==="전체"?all:all.filter(c=>(S.filter==="Y")===isY(c));
  const goal=(S.goals.find(g=>g.id===S.month)||{}).amount||0;
  let h='<div class="bar-row">'+monthNav()+'<div class="chips">'+(true?'<button class="btn" type="button" data-act="csv" data-k="month">엑셀 내려받기</button>':"")+"</div></div>"+entryBar("여기서 입력합니다","계약을 넣으면 합계와 조직도에 바로 반영됩니다",'<button class="btn pri lg" type="button" data-act="add-c">+ 계약 한 건 입력</button><button class="btn lg" type="button" data-act="paste">엑셀에서 여러 건 붙여넣기</button>');
  h+='<section class="tiles" style="margin-top:14px">'
    +'<div class="tile hero"><span class="lb">총 금액 (승인 Y)</span><span class="num">'+num(total)+'<small>원</small></span>'
      +(goal?'<span class="prog"><i style="width:'+Math.min(100,Math.round(total/goal*100))+'%"></i></span><span class="sub">목표 '+won(goal)+" | 달성률 "+Math.round(total/goal*100)+"%</span>":'<span class="sub">승인 '+ap.length+"건</span>")
      +(w()?'<button class="goalbtn" type="button" data-act="goal">'+(goal?"목표 수정":"월 목표 설정")+"</button>":"")+"</div>"
    +'<div class="tile"><span class="lb">1인 생산량 (위촉 전체 인원)</span><span class="num">'+(hc?num(total/hc):"0")+'<small>원</small></span><span class="sub">위촉 '+hc+"명 기준, 대표(사업단장) 제외</span></div>"
    +'<div class="tile"><span class="lb">1인 생산량 (가동 인원)</span><span class="num">'+(ac?num(total/ac):"0")+'<small>원</small></span><span class="sub">가동 '+ac+"명 | 가동률 "+(hc?Math.round(ac/hc*100):0)+"%</span></div>"
    +'<div class="tile"><span class="lb">미승인 (N)</span><span class="num">'+num(sum(no))+'<small>원</small></span><span class="sub">'+no.length+"건, 합계에서 제외</span></div></section>";
  h+='<section class="card" style="margin-top:14px"><div class="hd"><h2>'+y+'년 월별 승인 금액</h2><p>막대를 누르면 그 달로 이동합니다</p></div>'+bars(yearBars(S.contracts,y),mo-1,"mjump")+"</section>";
  // 지점별 현황
  const heads=sortedMembers().filter(isHead),bids=heads.map(x=>x.id);
  if(people.some(m=>!branchOf(m))||ap.some(c=>{const m=byId(c.memberId);return !m||!branchOf(m)}))bids.push("");
  h+='<section class="card" style="margin-top:14px"><div class="hd"><h2>지점별 '+mo+'월 현황</h2><p>인원은 지점장 포함, 대표(사업단장) 제외 | 가동은 승인 계약 1건 이상</p></div><div class="tw"><table class="mid"><thead><tr><th>지점</th><th class="n">전체 인원</th><th class="n">가동 인원</th><th class="n">가동률</th><th class="n">승인 건수</th><th class="n">승인 금액</th><th class="n">1인 생산량 (전체)</th><th class="n">1인 생산량 (가동)</th></tr></thead><tbody>';
  if(!bids.length)h+='<tr><td class="empty" colspan="8">직책이 지점장인 구성원을 등록하면 지점이 만들어집니다</td></tr>';
  bids.forEach(b=>{
    const ppl=people.filter(m=>branchOf(m)===b),pid=new Set(ppl.map(m=>m.id));
    const cs=ap.filter(c=>{const m=byId(c.memberId);return (m?branchOf(m):"")===b}),amt=sum(cs),act=new Set(cs.map(c=>c.memberId).filter(id=>pid.has(id))).size;
    h+="<tr><td><b>"+esc(branchName(b))+'</b></td><td class="n">'+ppl.length+'명</td><td class="n">'+act+'명</td><td class="n">'+(ppl.length?Math.round(act/ppl.length*100):0)+'%</td><td class="n">'+cs.length+'건</td><td class="n">'+won(amt)+'</td><td class="n">'+per(amt,ppl.length)+'</td><td class="n">'+per(amt,act)+"</td></tr>";
  });
  if(bids.length)h+='</tbody><tfoot><tr><td>전체</td><td class="n">'+hc+'명</td><td class="n">'+ac+'명</td><td class="n">'+(hc?Math.round(ac/hc*100):0)+'%</td><td class="n">'+ap.length+'건</td><td class="n">'+won(total)+'</td><td class="n">'+per(total,hc)+'</td><td class="n">'+per(total,ac)+"</td></tr></tfoot>";else h+="</tbody>";
  h+="</table></div></section>";
  h+='<section class="card" style="margin-top:14px"><div class="hd"><h2>'+mo+'월 계약 내역</h2><div class="chips">'+["전체","Y","N"].map(f=>'<button class="chip" type="button" data-act="filter" data-f="'+f+'" aria-pressed="'+(S.filter===f)+'">'+(f==="전체"?f:"승인 "+f)+"</button>").join("")+"</div></div>"+contractTable(shown,"이 달에 등록된 계약이 없습니다")+"</section>";
  const mrows=sortedMembers().filter(m=>inMonth(m,S.month)).map(m=>{const mine=ap.filter(c=>c.memberId===m.id);return{key:m.id,cnt:mine.length,amt:sum(mine)}}).filter(r=>r.amt>0||(byId(r.key).countIn!==false)).sort((a,b)=>b.amt-a.amt);
  const im={};ap.forEach(c=>{const k=c.insurer||"미입력";(im[k]=im[k]||{key:k,cnt:0,amt:0}).cnt++;im[k].amt+=Number(c.amount)||0});
  h+='<div class="two" style="margin-top:14px">'+rankCard("설계사별 "+mo+"월 업적",mrows,total,true)+rankCard("보험사별 "+mo+"월 업적",Object.values(im).sort((a,b)=>b.amt-a.amt),total,false)+"</div>";
  return h;
}

function roleKind(m){return /대표|사업단장/.test(m.role||"")?"top":isHead(m)?"head":"fa"}
function monthAmt(id){return sum(S.contracts.filter(c=>c.memberId===id&&c.date&&c.date.slice(0,7)===S.month&&isY(c)))}
function brOpen(id){return id in S.brOpen?S.brOpen[id]:!(window.matchMedia&&matchMedia("(max-width:760px)").matches)}
function tnode(m,kind){
  const k=roleKind(m),mo=Number(S.month.slice(5,7)),base='<button class="tn '+kind+" r-"+k+(hasLeft(m)?" dim":"")+'" type="button" data-act="sel" data-id="'+esc(m.id)+'" aria-pressed="'+(S.sel===m.id)+'">';
  if(kind==="t-head"){const st=branchStats(m.id);return base+'<span class="tb">'+esc(branchName(m.id))+'</span><span class="tnm"><b class="rn">'+esc(m.name)+'</b><i class="rt">'+esc(m.role||"지점장")+'</i></span><span class="ts">'+st.total+"명 | 가동 "+st.active+"명 | <b>"+won(st.amt)+"</b></span></button>"}
  if(kind==="t-top")return base+'<span class="tnm"><b class="rn">'+esc(m.name)+'</b><i class="rt">'+esc(m.role||"")+"</i>"+(m.job?'<span class="ts">'+esc(m.job)+"</span>":"")+"</span></button>";
  return base+'<span class="tnm"><b class="rn">'+esc(m.name)+"</b>"+(hasLeft(m)?'<i class="rt">해촉</i>':"")+'</span><span class="ta">'+won(monthAmt(m.id))+"</span></button>";
}
function codesHtml(m){
  const have={},etc=[];
  (Array.isArray(m.codes)?m.codes:[]).forEach(c=>{if(!c||!c.code)return;const n=insNorm(c.co);if(n)have[n]=c.code;else etc.push({co:c.co||"이름 미입력",code:c.code})});
  const grp={"생명보험":INS_LIST["생명보험"],"손해보험":INS_LIST["손해보험"]};if(etc.length)grp["기타"]=etc.map(c=>c.co);
  let h='<div class="sec"><h2>원수사 코드</h2><div class="ctypes">'+Object.keys(grp).map(t=>'<label class="csel'+(S.codeType===t&&S.codeCo?" on":"")+'"><span>'+t+'</span><select data-csel="'+t+'" aria-label="'+t+' 선택"><option value="">'+t+(t==="기타"?"":"사")+" 선택</option>"+grp[t].map(x=>'<option value="'+esc(x)+'"'+(S.codeType===t&&S.codeCo===x?" selected":"")+">"+esc(x)+"</option>").join("")+"</select></label>").join("")+"</div>";
  if(!S.codeCo||!grp[S.codeType]||grp[S.codeType].indexOf(S.codeCo)<0)return h+'<p class="chint">보험사를 고르면 코드가 나옵니다</p></div>';
  const code=S.codeType==="기타"?(etc.find(c=>c.co===S.codeCo)||{}).code:have[S.codeCo];
  return h+'<div class="codebox'+(code?"":" none")+'"><span>'+esc(S.codeCo)+" 코드</span><b>"+esc(code||"미등록")+"</b></div></div>";
}
function cardHtml(m){
  const mo=Number(S.month.slice(5,7)),amt=sum(S.contracts.filter(c=>c.memberId===m.id&&c.date&&c.date.slice(0,7)===S.month&&isY(c)));
  return '<button class="node r-'+roleKind(m)+(hasLeft(m)?" dim":"")+'" type="button" data-act="sel" data-id="'+esc(m.id)+'" data-q="'+esc((m.name+" "+(m.incaNo||"")+" "+(m.job||"")).toLowerCase())+'" aria-pressed="'+(S.sel===m.id)+'"><span class="nm"><b class="rn">'+esc(m.name)+"</b>"+(m.role?'<span class="role">'+esc(m.role)+"</span>":"")+'</span><span class="ln">'+esc(m.job||"직업 미입력")+'</span><span class="ln">사번 '+esc(m.incaNo||"미입력")+'</span><span class="ln">위촉 '+esc(m.joinDate||"미입력")+"</span>"+(hasLeft(m)?'<span class="ln">해촉 '+esc(m.leftDate)+"</span>":"")+'<span class="amt">'+mo+"월 "+won(amt)+"</span></button>";
}
function detailHtml(m){

    const mine=S.contracts.filter(c=>c.memberId===m.id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const myL=S.lapses.filter(c=>c.memberId===m.id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const years=Array.from(new Set(mine.map(c=>String(c.date).slice(0,4)).concat([today().slice(0,4)]))).sort().reverse();
    if(S.selYear!=="전체"&&years.indexOf(S.selYear)<0)S.selYear="전체";
    const list=S.selYear==="전체"?mine:mine.filter(c=>c.date.slice(0,4)===S.selYear);
    const ap=approved(list),boss=m.parentId&&byId(m.parentId),b=branchOf(m);
    let h='<section class="card" id="detail" style="margin:4px 0 14px;border-color:var(--accent)"><div class="hd"><h2 class="r-'+roleKind(m)+'"><b class="rn">'+esc(m.name)+"</b>"+(m.role?" "+esc(m.role):"")+(hasLeft(m)?' <span class="pill no">해촉</span>':"")+'</h2><div class="chips">'+(true?'<button class="btn sm" type="button" data-act="csv" data-k="member">엑셀 내려받기</button>':"")+(w()?'<button class="btn sm" type="button" data-act="edit-m" data-id="'+esc(m.id)+'">정보 수정</button><button class="btn sm pri" type="button" data-act="add-c" data-id="'+esc(m.id)+'">+ 계약 추가</button>':"")+"</div></div>";
    h+='<div class="who"><span>직업 <b>'+esc(m.job||"미입력")+"</b></span><span>인카 사번 <b>"+esc(m.incaNo||"미입력")+"</b></span><span>위촉날짜 <b>"+esc(m.joinDate||"미입력")+"</b></span>"+(m.leftDate?"<span>해촉날짜 <b>"+esc(m.leftDate)+"</b></span>":"")+"<span>소속 <b>"+esc(branchName(b))+"</b></span>"+(boss?"<span>상위자 <b>"+esc(boss.name)+"</b></span>":"")+"</div>";
    h+=codesHtml(m);
    h+='<div class="sec"><div class="hd" style="margin:0"><h2>계약 내역</h2><div class="chips">'+["전체"].concat(years).map(y=>'<button class="chip" type="button" data-act="year" data-y="'+y+'" aria-pressed="'+(S.selYear===y)+'">'+(y==="전체"?y:y+"년")+"</button>").join("")+"</div></div>";
    h+='<div class="minis"><span>승인 금액<b>'+won(sum(ap))+"</b></span><span>승인 건수<b>"+ap.length+"건</b></span>"+(S.selYear!=="전체"?"<span>월평균<b>"+won(sum(ap)/12)+"</b></span>":"")+"</div>";
    if(S.selYear!=="전체")h+=bars(yearBars(mine,S.selYear),-1,null);
    h+=contractTable(list,"이 기간에 등록된 계약이 없습니다")+"</div>";
    if(myL.length)h+='<div class="sec"><h2>실효 내역</h2>'+lapseTable(myL,"")+"</div>";
    h+="</section>";
  return h;
}
function branchStats(id){
  const ppl=counted(S.month).filter(m=>branchOf(m)===id),pid=new Set(ppl.map(m=>m.id));
  const cs=S.contracts.filter(c=>{const x=byId(c.memberId);return x&&branchOf(x)===id&&c.date&&c.date.slice(0,7)===S.month&&isY(c)});
  return {total:ppl.length,active:new Set(cs.map(c=>c.memberId).filter(x=>pid.has(x))).size,amt:sum(cs)};
}
function viewOrg(){
  const leftN=S.members.filter(hasLeft).length,mo=Number(S.month.slice(5,7));
  const ms=sortedMembers().filter(m=>S.showLeft||!hasLeft(m)||m.id===S.sel);
  const heads=sortedMembers().filter(isHead),sel=S.sel&&byId(S.sel);
  const tools='<input id="org-q" class="search" type="search" placeholder="이름, 사번 검색" aria-label="이름, 사번 검색" autocomplete="off">'+(leftN?'<button class="chip" type="button" data-act="toggle-left" aria-pressed="'+S.showLeft+'">해촉자 '+leftN+"명 보기</button>":"");
  let h=entryBar("여기서 입력합니다","명단이 없어도 계약 입력 때 이름을 바로 넣을 수 있습니다",'<button class="btn pri lg" type="button" data-act="add-m">+ 구성원 한 명 입력</button><button class="btn lg" type="button" data-act="paste" data-k="members">엑셀에서 여러 명 붙여넣기</button>');
  const tops=ms.filter(m=>!branchOf(m)&&roleKind(m)==="top"),loose=ms.filter(m=>!branchOf(m)&&roleKind(m)!=="top");
  const cols=heads.filter(hd=>ms.indexOf(hd)>=0).map(hd=>({id:hd.id,head:hd,kids:ms.filter(m=>branchOf(m)===hd.id&&m.id!==hd.id)}));
  if(loose.length)cols.push({id:"_hq",head:null,kids:loose});
  h+='<section class="card" style="margin-top:14px"><div class="hd"><div><h2>조직도</h2><p>이름을 누르면 코드와 계약 내역이 열립니다 <span style="white-space:nowrap">| 재직 '+(S.members.length-leftN)+"명, 지점 "+heads.length+'개</span></p><p class="legend"><span class="r-top"><i></i>대표</span><span class="r-head"><i></i>지점장</span><span class="r-fa"><i></i>FA</span></p></div><div class="chips">'+tools+"</div></div>";
  h+='<div data-main>';
  if(!ms.length)h+='<p style="color:var(--ink3);text-align:center;padding:28px 0;margin:0">등록된 구성원이 없습니다</p>';
  else{
    h+='<div class="oc-wrap"><div class="oc'+(tops.length?"":" notop")+'">';
    if(tops.length)h+='<div class="oc-top">'+tops.map(m=>tnode(m,"t-top")).join("")+"</div>";
    if(cols.length)h+='<div class="oc-brs" style="--n:'+cols.length+'">'+cols.map(c=>{const op=brOpen(c.id);return '<div class="oc-br">'+(c.head?tnode(c.head,"t-head"):'<div class="tn t-head nohead"><span class="tb">지점 미배정</span><span class="ts">'+c.kids.length+"명</span></div>")+(c.kids.length?'<button class="oc-tg" type="button" data-act="br-toggle" data-id="'+esc(c.id)+'" aria-expanded="'+op+'">구성원 '+c.kids.length+"명 "+(op?"접기 ▴":"보기 ▾")+"</button>"+(op?'<div class="oc-kids">'+c.kids.map(m=>tnode(m,"t-fa")).join("")+"</div>":""):'<p class="oc-none">구성원 없음</p>')+"</div>"}).join("")+"</div>";
    h+="</div></div>";
  }
  if(sel)h+=detailHtml(sel);
  h+='</div><div class="cards" data-results hidden>'+ms.map(cardHtml).join("")+"</div>";
  return h+"</section>";
}
function clearQ(){const i=$("#org-q");if(i)i.value=""}
function applySearch(){
  const i=$("#org-q");if(!i)return;
  const q=i.value.trim().toLowerCase(),res=$("[data-results]"),main=$("[data-main]");
  if(res){res.hidden=!q;main.hidden=!!q}
  document.querySelectorAll(".node").forEach(n=>{n.hidden=!!q&&n.dataset.q.indexOf(q)<0});
}
document.addEventListener("input",e=>{if(e.target.id==="org-q")applySearch()});
document.addEventListener("change",e=>{const t=e.target;if(!t.dataset||!t.dataset.csel)return;S.codeType=t.value?t.dataset.csel:null;S.codeCo=t.value||null;render()});
function monthNav(){const y=Number(S.month.slice(0,4)),mo=Number(S.month.slice(5,7));return '<div class="monthnav"><button class="btn icon" type="button" data-act="mprev" aria-label="이전 달">‹</button><button class="mpick" type="button" data-act="mpick" aria-haspopup="true" aria-expanded="'+!!S.mpick+'" title="달 고르기">'+y+"년 "+mo+'월 <span aria-hidden="true">▾</span></button>'+(S.mpick?'<div class="mpop" role="dialog" aria-label="달 고르기"><div class="mpop-y"><button class="btn icon" type="button" data-act="mpy" data-d="-1" aria-label="이전 해">‹</button><b>'+S.mpick+'년</b><button class="btn icon" type="button" data-act="mpy" data-d="1" aria-label="다음 해">›</button></div><div class="mpop-g">'+[1,2,3,4,5,6,7,8,9,10,11,12].map(n=>{const k=S.mpick+"-"+String(n).padStart(2,"0"),has=S.contracts.some(c=>String(c.date).slice(0,7)===k);return'<button type="button" data-act="mset" data-m="'+k+'" aria-pressed="'+(k===S.month)+'"'+(k===today().slice(0,7)?' class="now"':"")+">"+n+"월"+(has?'<i></i>':"")+"</button>"}).join("")+'</div><p>점이 있는 달은 입력된 계약이 있습니다</p></div>':"")+'<button class="btn icon" type="button" data-act="mnext" aria-label="다음 달">›</button><button class="btn sm" type="button" data-act="mnow">이번 달</button></div>'}
function fcMonth(){return S.forecasts.filter(c=>c.date&&c.date.slice(0,7)===S.month).sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.savedAt||"").localeCompare(String(b.savedAt||"")))}
const fcY=c=>c.done==="Y";
function fcTable(list,empty){
  const ed=wf();
  let h='<div class="tw"><table><thead><tr><th>계약예정일</th><th>담당 FA</th><th>계피</th><th>보험사</th><th>상품명</th><th class="n">월납</th><th>체결여부</th><th>특이사항</th>'+(ed?"<th></th>":"")+"</tr></thead><tbody>";
  if(!list.length)h+='<tr><td class="empty" colspan="'+(ed?9:8)+'">'+empty+"</td></tr>";
  list.forEach(c=>{
    const pill='<span class="pill '+(fcY(c)?"ok":"wait")+'">'+(fcY(c)?"Y":"N")+"</span>";
    h+="<tr><td>"+esc(c.date)+"</td><td>"+memberLink(c.memberId)+"</td><td>"+esc(c.ctp)+"</td><td>"+esc(c.insurer)+"</td><td>"+esc(c.product)+'</td><td class="n">'+won(c.amount)+"</td><td>"+(ed?'<button class="pillbtn" type="button" data-act="fc-toggle" data-id="'+esc(c.id)+'" title="누르면 Y, N 이 바뀝니다">'+pill+"</button>":pill)+'</td><td class="memo">'+esc(c.memo)+"</td>"+(ed?'<td><div class="acts"><button class="btn sm" type="button" data-act="edit-f" data-id="'+esc(c.id)+'">수정</button>'+delBtn("forecasts",c.id)+"</div></td>":"")+"</tr>";
  });
  if(!list.length)h+="</tbody>";
  if(list.length)h+='</tbody><tfoot><tr><td colspan="5">합계 '+list.length+"건 (체결 Y "+list.filter(fcY).length+'건)</td><td class="n">'+won(sum(list))+'</td><td colspan="'+(ed?3:2)+'">체결 Y '+won(sum(list.filter(fcY)))+"</td></tr></tfoot>";
  return h+"</table></div>";
}
function fcCalendar(list){
  const y=Number(S.month.slice(0,4)),mo=Number(S.month.slice(5,7)),first=new Date(y,mo-1,1).getDay(),days=new Date(y,mo,0).getDate(),td=today();
  let h='<div class="cal"><div class="cal-h">'+["일","월","화","수","목","금","토"].map(d=>"<span>"+d+"</span>").join("")+'</div><div class="cal-g">';
  for(let i=0;i<first;i++)h+='<span class="cal-x"></span>';
  for(let d=1;d<=days;d++){
    const k=S.month+"-"+pad(d),mine=list.filter(c=>c.date===k);
    h+='<button type="button" class="cal-d'+(k===td?" now":"")+(mine.length?" has":"")+'" data-act="fc-day" data-d="'+k+'" aria-pressed="'+(S.fDay===k)+'"><b>'+d+"</b>"+(mine.length?'<span class="cal-n">'+mine.length+'건</span><span class="cal-a">'+num(Math.round(sum(mine)/10000))+"만</span>"+mine.slice(0,3).map(c=>'<span class="cal-c '+(fcY(c)?"y":"n")+'">'+esc(nameOf(c.memberId))+" "+num(Math.round((Number(c.amount)||0)/10000))+"만</span>").join("")+(mine.length>3?'<span class="cal-m">외 '+(mine.length-3)+"건</span>":""):"")+"</button>";
  }
  return h+'</div><p class="cal-leg"><span class="cal-c y">체결 Y</span><span class="cal-c n">미체결 N</span>날짜를 누르면 그날 예정만 아래에 나옵니다</p></div>';
}
function viewForecast(){
  const mo=Number(S.month.slice(5,7)),list=fcMonth(),yes=list.filter(fcY);
  if(S.fDay&&S.fDay.slice(0,7)!==S.month)S.fDay=null;
  let h='<div class="bar-row">'+monthNav()+'<div class="chips"><div class="seg">'+[["list","목록"],["cal","달력"]].map(v=>'<button type="button" data-act="fc-view" data-v="'+v[0]+'" aria-pressed="'+(S.fView===v[0])+'">'+v[1]+"</button>").join("")+'</div><button class="btn" type="button" data-act="csv" data-k="fc">엑셀 내려받기</button></div></div>';
  if(!S.fcReady)h+='<div class="note warn" style="margin-top:12px"><span>예상 계약을 저장하려면 구글 시트의 연결 코드를 새 버전으로 바꿔야 합니다</span><a class="link" href="./setup.html#update">바꾸는 방법 보기</a></div>';
  h+=wf()?'<div class="entry"><div><b>여기서 입력합니다</b><span>지점장도 직접 넣고 고칠 수 있습니다</span></div><div class="chips"><button class="btn pri lg" type="button" data-act="add-f">+ 예상 계약 입력</button></div></div>':"";
  h+='<section class="tiles" style="margin-top:14px"><div class="tile hero"><span class="lb">'+mo+'월 예상 월납 합계</span><span class="num">'+num(sum(list))+'<small>원</small></span><span class="sub">예상 '+list.length+'건</span></div><div class="tile"><span class="lb">체결 (Y)</span><span class="num">'+num(sum(yes))+'<small>원</small></span><span class="sub">'+yes.length+'건</span></div><div class="tile"><span class="lb">미체결 (N)</span><span class="num">'+num(sum(list)-sum(yes))+'<small>원</small></span><span class="sub">'+(list.length-yes.length)+'건</span></div><div class="tile"><span class="lb">체결률 (건수 기준)</span><span class="num">'+(list.length?Math.round(yes.length/list.length*100):0)+'<small>%</small></span><span class="sub">체결 '+yes.length+"건 / 예상 "+list.length+'건</span></div></section>';
  if(S.fView==="cal")h+='<section class="card" style="margin-top:14px"><div class="hd"><h2>'+mo+"월 예상 계약 달력</h2></div>"+fcCalendar(list)+"</section>";
  const shown=S.fView==="cal"&&S.fDay?list.filter(c=>c.date===S.fDay):list;
  h+='<section class="card" style="margin-top:14px"><div class="hd"><h2>'+(S.fView==="cal"&&S.fDay?Number(S.fDay.slice(8))+"일 예상 계약":mo+"월 예상 계약")+"</h2>"+(S.fView==="cal"&&S.fDay?'<button class="chip" type="button" data-act="fc-day" data-d="">'+mo+"월 전체 보기</button>":wf()?"<p>체결여부의 Y, N 을 누르면 바로 바뀝니다</p>":"")+"</div>"+fcTable(shown,"이 "+(S.fView==="cal"&&S.fDay?"날":"달")+"에 등록된 예상 계약이 없습니다")+"</section>";
  return h;
}
function fFill(type,val){const el=$("#f-insurer"),list=INS_LIST[type]||[];let h='<option value="">'+(type?type+"사 선택":"먼저 구분을 고르세요")+"</option>"+list.map(x=>"<option>"+esc(x)+"</option>").join("");if(val&&!list.includes(val))h+='<option value="'+esc(val)+'">'+esc(val)+"</option>";el.innerHTML=h;el.disabled=!type&&!val;el.value=val||""}
function openForecast(rec){
  if(!S.members.length&&!w()){toast("아직 등록된 이름이 없습니다, 입력 담당자에게 문의해 주세요");return}
  S.editF=rec?rec.id:null;$("#f-title").textContent=rec?"예상 계약 수정":"예상 계약 추가";
  const first=sortedMembers().filter(m=>!hasLeft(m))[0]||sortedMembers()[0];
  fillMemberSelect($("#f-member"),rec?rec.memberId:(first?first.id:""),false,null,true,w());
  const d=today();$("#f-date").value=rec?rec.date:(S.fDay||(d.slice(0,7)===S.month?d:S.month+"-01"));
  const iv=rec?insNorm(rec.insurer)||rec.insurer||"":"",it=insType(iv)||(rec?"":"생명보험");$("#f-instype").value=it;fFill(it,iv);
  $("#f-amount").value=rec&&rec.amount?Number(rec.amount).toLocaleString("ko-KR"):"";$("#f-product").value=rec?rec.product||"":"";$("#f-ctp").value=rec?rec.ctp||"":"";$("#f-done").value=rec&&fcY(rec)?"Y":"N";$("#f-memo").value=rec?rec.memo||"":"";
  $("#f-msg").textContent="";$("#dlg-f").showModal();
}
function viewLapse(){
  const all=S.lapses.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const years=Array.from(new Set(all.map(c=>String(c.date).slice(0,4)))).sort().reverse();
  if(S.lapseYear!=="전체"&&years.indexOf(S.lapseYear)<0)S.lapseYear="전체";
  const list=S.lapseYear==="전체"?all:all.filter(c=>String(c.date).slice(0,4)===S.lapseYear),live=list.filter(l=>l.state!=="부활");
  let h='<div class="bar-row"><div class="chips">'+["전체"].concat(years).map(y=>'<button class="chip" type="button" data-act="lyear" data-y="'+y+'" aria-pressed="'+(S.lapseYear===y)+'">'+(y==="전체"?y:y+"년")+"</button>").join("")+'</div><div class="chips">'+(true?'<button class="btn" type="button" data-act="csv" data-k="lapse">엑셀 내려받기</button>':"")+"</div></div>"+entryBar("여기서 입력합니다","실효 건은 월별 업적과 따로 관리됩니다",'<button class="btn pri lg" type="button" data-act="add-l">+ 실효 건 입력</button>');
  h+='<section class="tiles three" style="margin-top:14px"><div class="tile"><span class="lb">실효 건수</span><span class="num">'+live.length+'<small>건</small></span><span class="sub">부활 건 제외</span></div><div class="tile"><span class="lb">실효 금액 (월납 보험료)</span><span class="num">'+num(sum(live))+'<small>원</small></span><span class="sub">월별 업적 합계에는 반영하지 않습니다</span></div><div class="tile"><span class="lb">부활</span><span class="num">'+(list.length-live.length)+'<small>건</small></span><span class="sub">상태를 부활로 바꾼 건</span></div></section>';
  h+='<section class="card" style="margin-top:14px"><div class="hd"><h2>실효 내역</h2><p>월별 업적과 따로 관리합니다 | 계약 내역의 실효 등록 버튼으로도 넣을 수 있습니다</p></div>'+lapseTable(list,"등록된 실효 건이 없습니다")+"</section>";
  return h;
}

function viewGate(){
  if(S.conn==="nourl")return '<section class="card login"><h2>아직 저장소가 연결되지 않았습니다</h2><p>구글 시트 연결을 마치면 이 화면에서 바로 쓸 수 있습니다</p><p><a class="link" href="./setup.html">구글 시트 연결 방법 보기</a></p><p><a class="link" href="./demo/">예시 화면 먼저 보기</a></p></section>';
  return '<section class="card login"><h2>비밀번호를 입력해 주세요</h2><p>입력용 비밀번호로 들어오면 추가와 수정이 되고, 열람용 비밀번호로 들어오면 보기만 됩니다</p><form id="form-pw" style="display:flex;flex-direction:column;gap:10px"><input id="pw" type="password" autocomplete="current-password" aria-label="비밀번호"><p class="msg" id="pw-msg">'+esc(S.gateMsg||"")+'</p><button class="btn pri lg" type="submit">들어가기</button></form></section>';
}
function render(){
  document.querySelectorAll(".tabs button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.v===S.view)));
  let n="";
  if(S.conn==="none")n+='<div class="note err"><span>자료를 불러오지 못했습니다 | 인터넷 연결을 확인하고 다시 시도해 주세요</span><button class="btn sm" type="button" data-act="reload">다시 시도</button></div>';
  else if(S.conn==="loading")n+='<div class="note">자료를 불러오는 중입니다</div>';
  if(S.conn==="ok"&&S.db&&!S.canWrite)n+='<div class="note">보기 전용으로 들어왔습니다 | 입력은 담당 실무자가 합니다'+(S.viewWrite.indexOf("forecasts")>=0?" (예상 계약 탭은 직접 고칠 수 있습니다)":"")+"</div>";
  if(DEMO)n+='<div class="note warn"><span>예시 화면입니다 | 이름은 OOO, 증번과 코드는 모두 가상이고 여기서 고친 내용은 저장되지 않습니다</span></div>';
  $("#hbtns").hidden=DEMO||S.conn!=="ok";
  $("#notes").innerHTML=n?'<div style="display:flex;flex-direction:column;gap:8px">'+n+"</div>":"";
  const q0=$("#org-q"),qv=q0?q0.value:"";
  if(S.conn==="login"||S.conn==="nourl"||S.conn==="loading"||S.conn==="none"){$("#app").innerHTML=S.conn==="login"||S.conn==="nourl"?viewGate():"";const pi=$("#pw");if(pi)pi.focus();return}
  $("#app").innerHTML=S.view==="org"?viewOrg():S.view==="lapse"?viewLapse():S.view==="forecast"?viewForecast():viewMonthly();
  const q1=$("#org-q");if(q1&&qv){q1.value=qv;applySearch()}
}

/* ---------- 저장 ---------- */
let toastT=null,busy=false;
function toast(t){const el=$("#toast");el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{el.hidden=true},2600)}
function failText(e){const c=e&&e.code;if(c==="view_only"){S.canWrite=false;render();return"열람용 비밀번호로는 입력할 수 없습니다"}if(c==="auth"||c==="locked"){return"비밀번호가 바뀌었습니다, 로그아웃 후 다시 들어와 주세요"}return"저장하지 못했습니다, 잠시 후 다시 시도해 주세요"}
const col=n=>S.db.collection(n);
const moneyInput=e=>{const v=e.target.value.replace(/[^\d]/g,"");e.target.value=v?Number(v).toLocaleString("ko-KR"):""};
$("#c-amount").addEventListener("input",moneyInput);$("#f-amount").addEventListener("input",moneyInput);$("#g-amount").addEventListener("input",moneyInput);

function fillMemberSelect(sel,cur,withNone,exclude,hideLeft,allowNew){
  sel.innerHTML=(withNone?'<option value="">없음 (최상위)</option>':"")+sortedMembers().filter(m=>m.id!==exclude&&(!hideLeft||!hasLeft(m)||m.id===cur)).map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+(m.role?" ("+esc(m.role)+")":"")+"</option>").join("")+(allowNew?'<option value="__new">+ 명단에 없는 이름 직접 입력</option>':"");
  sel.value=cur||"";if(allowNew&&!sel.value)sel.value="__new";
  const ni=document.getElementById(sel.id+"-new");if(ni){ni.value="";ni.hidden=sel.value!=="__new"}
}
// 명단에 없는 이름은 조직도에 임시로 만들어 둔다 (사번이 비어 있는 사람). 나중에 명단을 붙여넣으면 같은 이름에 정보가 채워진다
function tempMember(name,order){return {name:name,role:"FA",job:"",incaNo:"",joinDate:"",leftDate:"",parentId:"",branch:"",codes:[],countIn:true,order:order}}
async function pickMember(sel){
  if(sel.value!=="__new")return sel.value;
  const ni=document.getElementById(sel.id+"-new"),name=ni?ni.value.trim():"";if(!name)return"";
  const same=S.members.filter(x=>x.name===name);if(same.length===1)return same[0].id;
  if(same.length>1)throw {code:"dupname"};
  const ref=col("members").doc();await ref.set(tempMember(name,S.members.length+1));return ref.id;
}
document.addEventListener("change",e=>{const t=e.target;if(t.id==="c-member"||t.id==="f-member"){const ni=document.getElementById(t.id+"-new");if(ni){ni.hidden=t.value!=="__new";if(!ni.hidden)ni.focus()}}});

// 계약과 실효가 같은 입력 창을 쓴다 (mode: c 계약, l 실효)
function openEntry(mode,rec,pre){
  S.mode=mode;S.editId=rec?rec.id:null;pre=pre||{};
  const L=mode==="l",src=rec||pre;
  $("#c-title").textContent=L?(rec?"실효 수정":"실효 등록"):(rec?"계약 수정":"계약 추가");
  $("#c-date-lb").textContent=L?"실효일":"계약날짜";
  $("#c-status-f").hidden=L;$("#c-state-f").hidden=!L;$("#c-memo-f").hidden=!L;$("#c-more").hidden=!!rec||L;
  const first=sortedMembers().filter(m=>!hasLeft(m))[0]||sortedMembers()[0];
  fillMemberSelect($("#c-member"),src.memberId||(first?first.id:""),false,null,true,true);
  const d=today();
  $("#c-date").value=rec?rec.date:(L||d.slice(0,7)===S.month||S.view!=="monthly"?d:S.month+"-01");
  $("#c-contractor").value=src.contractor||"";$("#c-insured").value=src.insured||"";$("#c-policy").value=src.policyNo||"";
  $("#c-amount").value=src.amount?Number(src.amount).toLocaleString("ko-KR"):"";setInsurer(src.insurer||"");$("#c-product").value=src.product||"";
  $("#c-status").value=rec&&!L?(isY(rec)?"Y":"N"):"Y";$("#c-state").value=rec&&L?rec.state||"실효":"실효";$("#c-memo").value=rec&&L?rec.memo||"":"";
  $("#c-msg").textContent="";
  $("#dlg-c").showModal();
}
$("#c-instype").addEventListener("change",e=>fillInsurer(e.target.value,""));
$("#f-instype").addEventListener("change",e=>fFill(e.target.value,""));
$("#form-f").addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!S.db)return;
  const more=e.submitter&&e.submitter.value==="more";
  const data={date:$("#f-date").value,memberId:$("#f-member").value==="__new"?($("#f-member-new").value.trim()?"__new":""):$("#f-member").value,ctp:$("#f-ctp").value.trim(),amount:digits($("#f-amount").value),insurer:$("#f-insurer").value,product:$("#f-product").value.trim(),done:$("#f-done").value,memo:$("#f-memo").value.trim(),savedAt:new Date().toISOString()};
  if(!data.date||!data.memberId||!data.amount){$("#f-msg").textContent="계약예정일, 담당 FA, 월납은 꼭 입력해 주세요";return}
  busy=true;
  try{data.memberId=await pickMember($("#f-member"))}catch(err){$("#f-msg").textContent=err&&err.code==="dupname"?"같은 이름이 둘 이상 있습니다, 목록에서 골라 주세요":failText(err);busy=false;return}
  try{
    const c=col("forecasts"),ref=S.editF?c.doc(S.editF):c.doc();await ref.set(data);S.month=data.date.slice(0,7);
    if(more){S.editF=null;["#f-ctp","#f-amount","#f-product","#f-memo"].forEach(x=>{$(x).value=""});$("#f-done").value="N";$("#f-msg").textContent="";$("#f-ctp").focus();toast("저장했습니다, 다음 건을 입력하세요")}
    else{$("#dlg-f").close();toast("저장했습니다")}
    render();
  }catch(err){$("#f-msg").textContent=failText(err)}
  busy=false;
});
$("#form-c").addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!S.db)return;
  const more=e.submitter&&e.submitter.value==="more",L=S.mode==="l";
  const data={date:$("#c-date").value,memberId:$("#c-member").value==="__new"?($("#c-member-new").value.trim()?"__new":""):$("#c-member").value,contractor:$("#c-contractor").value.trim(),insured:$("#c-insured").value.trim(),policyNo:$("#c-policy").value.trim(),amount:digits($("#c-amount").value),insurer:$("#c-insurer").value,product:$("#c-product").value.trim(),savedAt:new Date().toISOString()};
  if(L){data.state=$("#c-state").value;data.memo=$("#c-memo").value.trim()}else data.status=$("#c-status").value;
  if(!data.date||!data.memberId||!data.contractor||!data.amount){$("#c-msg").textContent=(L?"실효일":"계약날짜")+", 설계사명, 계약자명, 금액은 꼭 입력해 주세요";return}
  busy=true;
  try{data.memberId=await pickMember($("#c-member"))}catch(err){$("#c-msg").textContent=err&&err.code==="dupname"?"같은 이름이 둘 이상 있습니다, 목록에서 골라 주세요":failText(err);busy=false;return}
  try{
    const c=col(L?"lapses":"contracts"),ref=S.editId?c.doc(S.editId):c.doc();
    await ref.set(data);
    if(!L&&S.view==="monthly")S.month=data.date.slice(0,7);
    if(more){["#c-contractor","#c-insured","#c-policy","#c-amount","#c-product"].forEach(s=>{$(s).value=""});$("#c-msg").textContent="";$("#c-contractor").focus();toast("저장했습니다, 다음 계약을 입력하세요")}
    else{$("#dlg-c").close();toast("저장했습니다")}
    render();
  }catch(err){$("#c-msg").textContent=failText(err)}
  busy=false;
});

function codeRows(m){
  const have={},extra=[];(m&&Array.isArray(m.codes)?m.codes:[]).forEach(c=>{if(!c||!(c.co||c.code))return;const n=insNorm(c.co);if(n)have[n]=c.code||"";else if(c.code)extra.push(c)});
  S.codeExtra=extra;
  return ["생명보험","손해보험"].map((t,i)=>{const n=INS_LIST[t].filter(x=>have[x]).length;return '<details class="cgrp"'+(i===0||n?" open":"")+"><summary>"+t+" "+INS_LIST[t].length+"곳 <small>(코드 입력 "+n+"곳)</small></summary><div class=\"cgrid\">"+INS_LIST[t].map(x=>'<label class="crow"><span>'+esc(x)+'</span><input type="text" class="m-cd" data-co="'+esc(x)+'" autocomplete="off" placeholder="코드" value="'+esc(have[x]||"")+'"></label>').join("")+"</div></details>"}).join("");
}
function openMember(m){
  S.editM=m?m.id:null;
  $("#m-title").textContent=m?"구성원 수정":"구성원 추가";
  $("#m-name").value=m?m.name||"":"";$("#m-role").value=m?m.role||"":"FA";$("#m-job").value=m?m.job||"":"";$("#m-inca").value=m?m.incaNo||"":"";$("#m-join").value=m?m.joinDate||"":today();$("#m-left").value=m?m.leftDate||"":"";$("#m-branch").value=m?m.branch||"":"";
  fillMemberSelect($("#m-parent"),m?m.parentId:(S.sel&&byId(S.sel)&&isHead(byId(S.sel))?S.sel:""),true,m?m.id:null,false);
  $("#m-count").checked=m?m.countIn!==false:true;
  $("#m-codes").innerHTML=codeRows(m);
  $("#m-del").hidden=!m;$("#m-del").textContent="삭제";$("#m-msg").textContent="";
  $("#dlg-m").showModal();
}
$("#m-role").addEventListener("input",e=>{$("#m-count").checked=!/대표|사업단장/.test(e.target.value)});
$("#form-m").addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!S.db)return;
  const old=S.editM&&byId(S.editM);
  const codes=[];document.querySelectorAll("#m-codes .m-cd").forEach(el=>{const code=el.value.trim();if(code)codes.push({co:el.dataset.co,code:code})});
  (S.codeExtra||[]).forEach(c=>codes.push(c));
  const data={name:$("#m-name").value.trim(),role:$("#m-role").value.trim(),job:$("#m-job").value.trim(),incaNo:$("#m-inca").value.trim(),joinDate:$("#m-join").value,leftDate:$("#m-left").value,parentId:$("#m-parent").value||"",branch:$("#m-branch").value.trim(),codes:codes,countIn:$("#m-count").checked,order:old?old.order||0:S.members.length+1};
  if(!data.name){$("#m-msg").textContent="이름을 입력해 주세요";return}
  for(let p=data.parentId,g=0;p&&g<50;g++){if(p===S.editM){$("#m-msg").textContent="자기 하위자는 상위자로 지정할 수 없습니다";return}const pm=byId(p);p=pm?pm.parentId:""}
  busy=true;
  try{const tmp=S.editM?[]:S.members.filter(x=>x.name===data.name&&!x.incaNo);const hit=tmp.length===1?tmp[0]:null;if(hit){data.order=hit.order||data.order;if(!data.codes.length)data.codes=hit.codes||[]}const ref=S.editM?col("members").doc(S.editM):hit?col("members").doc(hit.id):col("members").doc();await ref.set(data);S.sel=ref.id;$("#dlg-m").close();toast(hit?"이름만 넣어 둔 "+data.name+" 님에게 정보를 채웠습니다":"저장했습니다");render()}
  catch(err){$("#m-msg").textContent=failText(err)}
  busy=false;
});
$("#form-g").addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!S.db)return;
  const amount=digits($("#g-amount").value);busy=true;
  try{if(amount)await col("goals").doc(S.month).set({amount:amount});else await col("goals").doc(S.month).delete();$("#dlg-g").close();toast(amount?"목표를 저장했습니다":"목표를 지웠습니다");render()}
  catch(err){$("#g-msg").textContent=failText(err)}
  busy=false;
});

/* ---------- 엑셀 붙여넣기 ---------- */
function normDate(v){
  v=String(v||"").trim();let m=/^(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\.?$/.exec(v);
  if(m)return m[1]+"-"+pad(m[2])+"-"+pad(m[3]);
  m=/^(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\.?$/.exec(v);if(m)return S.month.slice(0,4)+"-"+pad(m[1])+"-"+pad(m[2]);
  m=/^(\d{4})(\d{2})(\d{2})$/.exec(v);return m?m[1]+"-"+m[2]+"-"+m[3]:"";
}
// 설계사는 사번으로 먼저 찾고, 없으면 이름으로 찾는다. 같은 이름이 둘 이상이면 사번을 쓰게 한다
function findMember(v){
  v=String(v||"").trim();if(!v)return{m:null};
  const byNo=S.members.filter(x=>x.incaNo&&x.incaNo===v);if(byNo.length===1)return{m:byNo[0]};
  const byName=S.members.filter(x=>x.name===v);
  return byName.length===1?{m:byName[0]}:{m:null,dup:byName.length>1};
}
const TOP=/대표|사업단장/;
function parseMembers(text){
  const out=[],ALL=INS_LIST["생명보험"].concat(INS_LIST["손해보험"]);
  let cmap=ALL.map((x,k)=>({co:x,col:6+k})); // 제목 줄이 없으면 양식 순서대로
  text.split(/\r?\n/).forEach((line,i)=>{
    const r=line.split("\t").map(x=>x.trim());if(!r.some(Boolean))return;
    if(/이름|성명/.test(r[0])){const mm=[];r.forEach((hx,k)=>{if(k<6)return;const n=insNorm(hx.replace(/코드$/,""));if(n)mm.push({co:n,col:k})});if(mm.length)cmap=mm;return} // 제목 줄: 보험사 이름으로 코드 칸을 찾는다
    const join=r[4]?normDate(r[4]):"",errs=[];
    if(!r[0])errs.push("이름");if(r[4]&&!join)errs.push("위촉날짜");
    const codes=cmap.filter(c=>r[c.col]).map(c=>({co:c.co,code:r[c.col]}));
    const ex=r[0]&&S.members.find(x=>x.name===r[0]&&(x.incaNo||"")===(r[3]||""));
    if(ex){if(!codes.length)errs.push("이미 등록된 사람");else{const keep=(ex.codes||[]).filter(c=>c&&c.code&&!codes.some(n=>n.co===insNorm(c.co)));const d=Object.assign({},ex,{_id:ex.id,codes:keep.concat(codes)});delete d.id;out.push({line:i+1,errs:[],upd:true,data:d});return}}
    const tmp=!ex&&r[0]?S.members.filter(x=>x.name===r[0]&&!x.incaNo):[];
    out.push({line:i+1,errs:errs,codes:codes,tmpId:tmp.length===1?tmp[0].id:"",raw:{name:r[0]||"",role:r[1]||"FA",job:r[2]||"",incaNo:r[3]||"",joinDate:join,bn:r[5]||""}});
  });
  // 상위자 연결: 지점장은 대표(사업단장) 밑, 나머지는 지점명이 같은 지점장 밑
  const ok=out.filter(r=>!r.errs.length&&!r.upd);ok.forEach(r=>{r.id=r.tmpId||newId()});
  const topOld=S.members.find(x=>TOP.test(x.role||"")),topNew=ok.find(r=>TOP.test(r.raw.role));
  const topId=topOld?topOld.id:(topNew?topNew.id:"");
  const heads={};S.members.filter(isHead).forEach(x=>{heads[branchName(x.id)]=x.id});
  ok.forEach(r=>{if(/지점장/.test(r.raw.role)&&r.raw.bn)heads[r.raw.bn]=r.id});
  let n=S.members.length;
  ok.forEach(r=>{
    const w=r.raw,head=/지점장/.test(w.role),top=TOP.test(w.role);
    let parentId="";
    if(top)parentId="";else if(head)parentId=topId;else if(w.bn){parentId=heads[w.bn]||"";if(!parentId)r.errs.push("지점명(그 지점의 지점장이 없음)")}
    r.data={_id:r.id,name:w.name,role:w.role,job:w.job,incaNo:w.incaNo,joinDate:w.joinDate,leftDate:"",parentId:parentId,branch:head?w.bn:"",codes:r.codes||[],countIn:!top,order:++n};
  });
  return out;
}
function parsePaste(text){
  const out=[];
  text.split(/\r?\n/).forEach((line,i)=>{
    const r=line.split("\t").map(x=>x.trim());if(!r.some(Boolean))return;
    if(/계약|날짜/.test(r[0]))return; // 제목 줄
    const nine=r.length>=9,date=normDate(r[0]),who=findMember(r[1]),m=who.m,amount=digits(r[5]),st=(nine?r[8]:r[7])||"",errs=[];
    if(!date)errs.push("계약날짜");if(!m&&(who.dup||!r[1]))errs.push(who.dup?"설계사명(동명이인, 이름 대신 사번으로)":"설계사명");if(!r[2])errs.push("계약자명");if(!amount)errs.push("금액");
    let insv="";if(nine&&r[6]){insv=insNorm(r[6]);if(insv===null){errs.push("보험사(목록에 없는 이름)");insv=""}}
    out.push({line:i+1,errs:errs,newName:m?"":(r[1]||""),data:{date:date,memberId:m?m.id:"",contractor:r[2]||"",insured:r[3]||"",policyNo:r[4]||"",amount:amount,insurer:insv,product:(nine?r[7]:r[6])||"",status:/^(y|o|승인|예)$/i.test(st)?"Y":"N"}});
  });
  return out;
}
function pastePreview(){
  const M=S.pasteKind==="members";
  S.paste=M?parseMembers($("#p-text").value):parsePaste($("#p-text").value);
  const ok=S.paste.filter(r=>!r.errs.length),bad=S.paste.filter(r=>r.errs.length);
  let h="";
  const upd=ok.filter(r=>r.upd).length,cn=M?ok.reduce((a,r)=>a+((r.upd?0:(r.data.codes||[]).length)),0):0;
  if(S.paste.length)h+="<b>저장할 수 있는 줄 "+ok.length+(M?"명</b>"+(upd?" | 이미 등록된 "+upd+"명은 코드만 고칩니다":"")+(cn?" | 새 인원 코드 "+cn+"개 포함":""):"건</b> | 합계 "+won(sum(ok.map(r=>r.data))));
  const nn=M?[]:Array.from(new Set(ok.map(r=>r.newName).filter(Boolean)));
  if(nn.length)h+='<div style="margin-top:6px">명단에 없는 이름 '+nn.length+"명은 조직도에 임시로 추가됩니다: "+esc(nn.slice(0,12).join(", "))+(nn.length>12?" 외 "+(nn.length-12)+"명":"")+"</div>";
  const tn=M?ok.filter(r=>r.tmpId).length:0;if(tn)h+='<div style="margin-top:6px">임시로 넣어 둔 '+tn+"명은 새로 추가하지 않고 정보를 채웁니다</div>";
  if(bad.length)h+='<div style="color:var(--no);margin-top:6px">확인이 필요한 줄 '+bad.length+"건 (저장에서 빠집니다)<br>"+bad.slice(0,8).map(r=>r.line+"번째 줄: "+esc(r.errs.join(", "))+" 확인").join("<br>")+(bad.length>8?"<br>외 "+(bad.length-8)+"건":"")+"</div>";
  $("#p-prev").innerHTML=h;$("#p-save").textContent=ok.length?ok.length+(M?"명 저장":"건 저장"):"저장";
}
$("#p-text").addEventListener("input",pastePreview);
$("#form-p").addEventListener("submit",async e=>{
  e.preventDefault();if(busy||!S.db)return;
  const ok=S.paste.filter(r=>!r.errs.length);if(!ok.length){$("#p-msg").textContent="저장할 수 있는 줄이 없습니다";return}
  busy=true;let done=0;
  try{$("#p-save").textContent="저장 중";if(S.pasteKind==="members"){const nw=ok.filter(r=>!r.upd&&!r.tmpId);if(nw.length)await S.db.bulk("members",nw.map(r=>r.data));for(const r of ok.filter(r=>r.upd||r.tmpId)){const d=Object.assign({},r.data),uid=d._id;delete d._id;await col("members").doc(uid).set(d)}done=ok.length;S.branch=null;$("#dlg-p").close();toast(done+"명을 저장했습니다")}
    else{const nm={};let on=S.members.length;ok.forEach(r=>{if(r.newName&&!nm[r.newName])nm[r.newName]=newId()});
      const mk=Object.keys(nm);if(mk.length)await S.db.bulk("members",mk.map(k=>Object.assign({_id:nm[k]},tempMember(k,++on))));
      ok.forEach(r=>{if(r.newName)r.data.memberId=nm[r.newName]});
      await S.db.bulk("contracts",ok.map(r=>Object.assign({savedAt:new Date().toISOString()},r.data)));done=ok.length;
    S.month=ok[0].data.date.slice(0,7);$("#dlg-p").close();toast(done+"건을 저장했습니다")}}
  catch(err){$("#p-msg").textContent=failText(err)+" ("+done+"건까지 저장됨)"}
  busy=false;render();
});

/* ---------- 엑셀 내려받기 (CSV) ---------- */
async function exportCsv(kind){
  let rows,head,name;
  const q=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
  if(kind==="fc"){
    head=["계약예정일","담당 FA","계피","보험사","상품명","월납","체결여부","특이사항"];
    rows=fcMonth().map(c=>[c.date,nameOf(c.memberId),c.ctp,c.insurer,c.product,c.amount,fcY(c)?"Y":"N",c.memo]);
    name="예상계약_"+S.month+".csv";
  }else if(kind==="lapse"){
    head=["실효일","설계사명","계약자명","피보험자","증번","금액","보험사","상품명","상태","메모"];
    rows=S.lapses.filter(c=>S.lapseYear==="전체"||String(c.date).slice(0,4)===S.lapseYear).sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(c=>[c.date,nameOf(c.memberId),c.contractor,c.insured,c.policyNo,c.amount,c.insurer,c.product,c.state||"실효",c.memo]);
    name="실효내역_"+(S.lapseYear==="전체"?"전체":S.lapseYear)+".csv";
  }else{
    head=["계약날짜","설계사명","계약자명","피보험자","증번","금액","보험사","상품명","승인여부"];
    let list;
    if(kind==="member"){list=S.contracts.filter(c=>c.memberId===S.sel&&(S.selYear==="전체"||c.date.slice(0,4)===S.selYear));name="계약내역_"+nameOf(S.sel)+"_"+S.selYear+".csv"}
    else{list=S.contracts.filter(c=>c.date&&c.date.slice(0,7)===S.month);name="월별업적_"+S.month+".csv"}
    rows=list.sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(c=>[c.date,nameOf(c.memberId),c.contractor,c.insured,c.policyNo,c.amount,c.insurer,c.product,isY(c)?"Y":"N"]);
  }
  if(!rows.length){toast("내려받을 내용이 없습니다");return}
  const url=URL.createObjectURL(new Blob(["\ufeff"+[head].concat(rows).map(r=>r.map(q).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const el=document.createElement("a");el.href=url;el.download=name.replace(/\s+/g,"");document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function shiftMonth(d){let y=Number(S.month.slice(0,4)),m=Number(S.month.slice(5,7))+d;if(m<1){m=12;y--}if(m>12){m=1;y++}S.month=y+"-"+pad(m)}
function setView(v){S.view=v;try{localStorage.setItem("perf.view",v)}catch(e){}if(location.hash!=="#"+v){try{history.replaceState(null,"","#"+v)}catch(e){location.hash=v}}}

document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-act]");if(!b){if(S.mpick&&!e.target.closest(".mpop")){S.mpick=0;render()}return}
  const a=b.dataset.act,id=b.dataset.id;
  if(a!=="mpick"&&a!=="mpy")S.mpick=S.mpick&&a==="mset"?S.mpick:0;
  if(a!=="del-yes"&&a!=="del-m")S.confirm=null;
  if(a==="view")setView(b.dataset.v);
  else if(a==="mpick"){S.mpick=S.mpick?0:Number(S.month.slice(0,4))}
  else if(a==="mpy"){S.mpick=Number(S.mpick)+Number(b.dataset.d)}
  else if(a==="mset"){S.month=b.dataset.m;S.mpick=0}
  else if(a==="mprev")shiftMonth(-1);
  else if(a==="mnext")shiftMonth(1);
  else if(a==="mnow")S.month=today().slice(0,7);
  else if(a==="mjump")S.month=S.month.slice(0,4)+"-"+pad(b.dataset.m);
  else if(a==="filter")S.filter=b.dataset.f;
  else if(a==="year")S.selYear=b.dataset.y;
  else if(a==="lyear")S.lapseYear=b.dataset.y;
  else if(a==="toggle-left")S.showLeft=!S.showLeft;
  else if(a==="br-toggle"){S.brOpen[id]=!brOpen(id)}
  else if(a==="sel"){const was=S.sel;S.sel=S.sel===id?null:id;if(S.sel!==was){S.codeType=null;S.codeCo=null}const sm=byId(id),sb=sm&&branchOf(sm);if(sb&&S.sel)S.brOpen[sb]=true;clearQ();render();const d=$("#detail");if(d)d.scrollIntoView({behavior:"smooth",block:"nearest"});return}
  else if(a==="open-member"){if(!byId(id))return;S.sel=id;S.selYear="전체";S.codeType=null;S.codeCo=null;const ob=branchOf(byId(id));if(ob)S.brOpen[ob]=true;setView("org");render();const d=$("#detail");if(d)d.scrollIntoView({block:"start"});return}
  else if(a==="add-c"){openEntry("c",null,{memberId:id});return}
  else if(a==="edit-c"){const c=S.contracts.find(x=>x.id===id);if(c)openEntry("c",c);return}
  else if(a==="add-l"){openEntry("l",null);return}
  else if(a==="edit-l"){const c=S.lapses.find(x=>x.id===id);if(c)openEntry("l",c);return}
  else if(a==="to-lapse"){const c=S.contracts.find(x=>x.id===id);if(c)openEntry("l",null,c);return}
  else if(a==="add-f"){openForecast(null);return}
  else if(a==="edit-f"){const c=S.forecasts.find(x=>x.id===id);if(c)openForecast(c);return}
  else if(a==="fc-view"){S.fView=b.dataset.v;S.fDay=null}
  else if(a==="fc-day"){S.fDay=b.dataset.d&&S.fDay!==b.dataset.d?b.dataset.d:null}
  else if(a==="fc-toggle"){const c=S.forecasts.find(x=>x.id===id);if(c&&!busy){busy=true;const d=Object.assign({},c,{done:fcY(c)?"N":"Y"});delete d.id;try{await col("forecasts").doc(id).set(d)}catch(err){toast(failText(err))}busy=false}}
  else if(a==="del")S.confirm=b.dataset.k+":"+id;
  else if(a==="del-yes"){S.confirm=null;try{await col(b.dataset.k).doc(id).delete();toast("삭제했습니다")}catch(err){toast(failText(err))}}
  else if(a==="add-m"){openMember(null);return}
  else if(a==="edit-m"){const m=byId(id);if(m)openMember(m);return}
  else if(a==="del-m"){
    const mid=S.editM;if(!mid)return;
    if(S.members.some(m=>m.parentId===mid)){$("#m-msg").textContent="하위 구성원이 있어 삭제할 수 없습니다, 먼저 상위자를 바꿔 주세요";return}
    if(S.contracts.some(c=>c.memberId===mid)||S.lapses.some(c=>c.memberId===mid)||S.forecasts.some(c=>c.memberId===mid)){$("#m-msg").textContent="등록된 계약이 있어 삭제할 수 없습니다, 해촉날짜를 입력해 주세요";return}
    if(S.confirm!=="m:"+mid){S.confirm="m:"+mid;b.textContent="정말 삭제";return}
    S.confirm=null;try{await col("members").doc(mid).delete();S.sel=null;$("#dlg-m").close();toast("삭제했습니다")}catch(err){$("#m-msg").textContent=failText(err)}
  }
  else if(a==="goal"){const g=S.goals.find(x=>x.id===S.month);$("#g-title").textContent=Number(S.month.slice(5,7))+"월 목표 설정";$("#g-amount").value=g&&g.amount?Number(g.amount).toLocaleString("ko-KR"):"";$("#g-msg").textContent="";$("#dlg-g").showModal();return}
  else if(a==="paste"){const M=b.dataset.k==="members";S.pasteKind=M?"members":"contracts";
    $("#p-title").textContent=M?"구성원 엑셀 붙여넣기":"계약 엑셀 붙여넣기";
    $("#p-help").innerHTML=M?"엑셀에서 여러 줄을 복사해 아래에 붙여넣으세요<br>열 순서: 이름, 직책, 직업, 인카 사번, 위촉날짜, 지점명, 그 뒤로 보험사별 코드 (양식 순서)<br>지점장 줄에는 직책에 지점장, 지점명에 그 지점 이름을 적습니다<br>구성원 줄은 지점명만 같게 적으면 그 지점장 밑으로 들어갑니다<br>이미 등록된 사람을 이름, 사번 그대로 다시 붙여넣으면 코드만 고칩니다":"엑셀에서 여러 줄을 복사해 아래에 붙여넣으세요<br>열 순서: 계약날짜, 설계사명, 계약자명, 피보험자, 증번, 금액, 보험사, 상품명, 승인여부(Y/N)<br>설계사명이 조직도에 없으면 그 이름으로 임시 추가됩니다 (동명이인은 사번으로)";
    const tp=$("#p-tpl");tp.href=(DEMO?"../":"./")+(M?"template-members.xlsx":"template-contracts.xlsx");tp.setAttribute("download",M?"인원추가_양식.xlsx":"계약입력_양식.xlsx");
    $("#p-text").value="";$("#p-msg").textContent="";pastePreview();$("#dlg-p").showModal();return}
  else if(a==="csv"){exportCsv(b.dataset.k);return}
  else if(a==="close"){document.getElementById(b.dataset.d).close();return}
  else if(a==="reload"){load();return}
  else if(a==="logout"){try{sessionStorage.removeItem("perf.pw")}catch(e){}PW="";S.db=null;COLS.forEach(k=>{S[k]=[]});S.gateMsg="";S.conn="login"}
  render();
});
window.addEventListener("hashchange",()=>{const v=location.hash.slice(1);if(VIEWS.indexOf(v)>=0&&v!==S.view){S.view=v;render()}});

/* ---------- 저장소 연결 ---------- */
let PW="";
async function api(body){
  const res=await fetch(API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(Object.assign({pw:PW},body))}); // text/plain 이라야 Apps Script 가 사전 요청 없이 받는다
  const out=await res.json();
  if(!out||!out.ok)throw {code:(out&&out.error)||"unavailable"};
  return out;
}
// 화면 코드는 collection(이름).doc(id).set / delete 만 쓴다. 예시 화면은 메모리에만, 실제 화면은 시트에도 쓴다
function makeDb(remote){
  const put=(name,id,data)=>{const a=S[name].filter(x=>x.id!==id);a.push(Object.assign({},data,{id:id}));S[name]=a};
  return {
    collection:name=>({doc:id=>{id=id||newId();return{id:id,
      set:async data=>{if(remote)await api({action:"set",col:name,id:id,data:data});put(name,id,data)},
      delete:async()=>{if(remote)await api({action:"delete",col:name,id:id});S[name]=S[name].filter(x=>x.id!==id)}}}}),
    bulk:async(name,rows)=>{const items=rows.map(d=>{const x=Object.assign({},d),id=x._id||newId();delete x._id;return{id:id,data:x}});if(remote)await api({action:"bulk",col:name,items:items});items.forEach(it=>put(name,it.id,it.data))}
  };
}
let lastLoad=0;
async function load(){
  if(DEMO||!API_URL||!PW)return;
  if(S.conn!=="ok"){S.conn="loading";render()}
  try{
    const out=await api({action:"load"});
    COLS.forEach(k=>{S[k]=Array.isArray(out.data[k])?out.data[k]:[]});
    S.fcReady=Array.isArray(out.data.forecasts);S.viewWrite=Array.isArray(out.viewWrite)?out.viewWrite:[];
    S.canWrite=out.role==="edit";S.db=makeDb(true);S.conn="ok";lastLoad=Date.now();
    try{sessionStorage.setItem("perf.pw",PW)}catch(e){}
  }catch(err){
    if(err&&(err.code==="auth"||err.code==="locked")){PW="";try{sessionStorage.removeItem("perf.pw")}catch(e){}S.gateMsg=err.code==="locked"?"잘못된 시도가 많아 잠시 잠겼습니다, 10분 뒤에 다시 해 주세요":"비밀번호가 맞지 않습니다";S.conn="login"}
    else if(S.conn!=="ok")S.conn="none";else toast("새 자료를 불러오지 못했습니다");
  }
  render();
}
document.addEventListener("submit",e=>{if(e.target.id!=="form-pw")return;e.preventDefault();PW=$("#pw").value.trim();if(!PW)return;S.gateMsg="";load()});
// 다른 사람이 넣은 자료가 보이도록, 창으로 돌아왔을 때 1분이 지났으면 다시 불러온다 (입력 창이 열려 있으면 건너뛴다)
window.addEventListener("focus",()=>{if(S.conn==="ok"&&!DEMO&&Date.now()-lastLoad>60000&&!document.querySelector("dialog[open]"))load()});

if(DEMO){
  const d=window.PERF_SAMPLE||{};COLS.forEach(k=>{S[k]=Array.isArray(d[k])?d[k].slice():[]});
  S.db=makeDb(false);S.conn="ok";render();
}else if(!API_URL){S.conn="nourl";render()}
else{
  try{PW=sessionStorage.getItem("perf.pw")||""}catch(e){}
  if(PW)load();else{S.conn="login";render()}
}
})();
