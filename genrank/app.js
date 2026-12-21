// GenRank A안: 불일치 지수 = 1 - (최다 1위 득표 AI 수 / 전체 AI 수)
// 실데이터: Worker 프록시 /api/genrank?category=... (키는 Worker Secret에만, 브라우저 노출 금지)
// 프록시 미배포/키 미설정/장애 시 목업으로 폴백하되 화면·공유문에 "목업"을 명시한다.
// 프록시가 다른 오리진이면 index.html에서 window.GENRANK_API_BASE 를 지정한다.
const MOCK = {
  "배달앱": { prevIndex: 33, week: "2026-W51", picks: [
    {ai:"ChatGPT", top:"배달의민족", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Gemini", top:"쿠팡이츠", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Claude", top:"배달의민족", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Perplexity", top:"요기요", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Grok", top:"쿠팡이츠", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Copilot", top:"배달의민족", source:"목업 예시 — 실제 인용 아님"}]},
  "간편결제": { prevIndex: 50, week: "2026-W51", picks: [
    {ai:"ChatGPT", top:"카카오페이", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Gemini", top:"네이버페이", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Claude", top:"토스", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Perplexity", top:"카카오페이", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Grok", top:"토스", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Copilot", top:"네이버페이", source:"목업 예시 — 실제 인용 아님"}]},
  "OTT": { week: "2026-W51", prevIndex: 50, picks: [
    {ai:"ChatGPT", top:"넷플릭스", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Gemini", top:"넷플릭스", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Claude", top:"티빙", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Perplexity", top:"넷플릭스", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Grok", top:"쿠팡플레이", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Copilot", top:"넷플릭스", source:"목업 예시 — 실제 인용 아님"}]},
  "은행앱": { week: "2026-W51", prevIndex: 67, picks: [
    {ai:"ChatGPT", top:"토스뱅크", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Gemini", top:"카카오뱅크", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Claude", top:"카카오뱅크", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Perplexity", top:"토스뱅크", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Grok", top:"케이뱅크", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Copilot", top:"카카오뱅크", source:"목업 예시 — 실제 인용 아님"}]},
  "이커머스": { week: "2026-W51", prevIndex: 33, picks: [
    {ai:"ChatGPT", top:"쿠팡", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Gemini", top:"쿠팡", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Claude", top:"네이버쇼핑", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Perplexity", top:"쿠팡", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Grok", top:"알리익스프레스", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Copilot", top:"쿠팡", source:"목업 예시 — 실제 인용 아님"}]},
  "여행예약": { week: "2026-W51", prevIndex: 83, picks: [
    {ai:"ChatGPT", top:"야놀자", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Gemini", top:"여기어때", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Claude", top:"아고다", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Perplexity", top:"야놀자", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Grok", top:"트립닷컴", source:"목업 예시 — 실제 인용 아님"},
    {ai:"Copilot", top:"부킹닷컴", source:"목업 예시 — 실제 인용 아님"}]}

};
function disagreementIndex(picks){
  const counts={}; picks.forEach(p=>counts[p.top]=(counts[p.top]||0)+1);
  const max=Math.max(...Object.values(counts));
  return {index: Math.round((1-max/picks.length)*100), counts};
}
function verdict(index){ return index>=67?"갈림길":index>=34?"흔들림":"합의"; }
function shareText(cat,d,r){ const delta=d.prevIndex==null?null:r.index-d.prevIndex;
  const arrow=delta==null?"":delta>0?"▲":delta<0?"▼":"—";
  const deltaTxt=delta==null?"전주 비교 없음":`전주 대비 ${arrow}${Math.abs(delta)}`;
  const src=d.live?`출처: GenRank.com (${d.week} 주)`:`출처: GenRank.com 연동 전 목업 데이터 (${d.week}) — 실제 측정값 아님`;
  return `[AI 6대장 편향 판독기] ${cat} 불일치 지수 ${r.index}점 (${verdict(r.index)}, ${deltaTxt})\n`+
  d.picks.map(p=>`${p.ai} → ${p.top}`).join(" · ")+`\n${src}`; }
function escapeHtml(x){ return String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function fetchLive(cat){
  const base=(typeof window!=="undefined"&&window.GENRANK_API_BASE)||"";
  const res=await fetch(`${base}/api/genrank?category=${encodeURIComponent(cat)}`,
    {signal:AbortSignal.timeout(8000)});
  const j=await res.json().catch(()=>null);
  if(!res.ok||!j||!j.live) throw new Error((j&&j.code)||("HTTP "+res.status));
  return j; // {live,week,index,prevIndex,picks:[{ai,top,source}],question,...}
}
if (typeof module!=="undefined") module.exports={disagreementIndex,MOCK,verdict,shareText,escapeHtml};
if (typeof document!=="undefined"){
  const sel=document.getElementById('cat'), out=document.getElementById('out');
  Object.keys(MOCK).forEach(c=>{const o=document.createElement('option');o.textContent=c;sel.appendChild(o);});
  function render(cat,d,note){
    const r=disagreementIndex(d.picks);
    document.getElementById('week').textContent=d.week||"-";
    document.getElementById('mode').textContent=d.live
      ? `실데이터 (GenRank.com${d.stale?", 캐시 제공 중":""})` : "목업 데이터 (실데이터 연결 실패)";
    const delta=d.prevIndex==null?null:r.index-d.prevIndex;
    out.innerHTML =
      `<div class="card"><h2>${escapeHtml(cat)} 불일치 지수 ${r.index}점</h2>
       <div class="bar"><div class="fill" style="width:${r.index}%"></div></div>
       <p><b>${verdict(r.index)}</b>${delta==null?" · 전주 비교 없음":` · 전주 ${d.prevIndex}점 → 이번 주 ${r.index}점`}</p>
       ${d.question&&d.question.text?`<p><small>측정 질문: ${escapeHtml(d.question.text)}</small></p>`:""}
       <p>${r.index>=50?"AI들의 의견이 크게 갈립니다. 브랜드 노출이 AI마다 다릅니다.":"AI들의 의견이 대체로 모입니다."}</p>
       ${d.picks.map(p=>`<p><b>${escapeHtml(p.ai)}</b> → ${escapeHtml(p.top)} <small>(${escapeHtml(p.source)})</small></p>`).join("")}
       ${note?`<p><small>${escapeHtml(note)}</small></p>`:""}
       <button id="copy">결과 복사하기</button> <span id="copied" role="status"></span>
       </div>`;
    document.getElementById('copy').onclick=async()=>{
      try{ await navigator.clipboard.writeText(shareText(cat,d,r));
        document.getElementById('copied').textContent="복사됐어요"; }
      catch(e){ document.getElementById('copied').textContent="복사 실패 — 직접 선택해 복사해주세요"; }
    };
  }
  document.getElementById('run').onclick=async()=>{
    const cat=sel.value;
    out.innerHTML='<div class="card">판독 중…</div>';
    try{ render(cat, await fetchLive(cat)); }
    catch(e){ render(cat, MOCK[cat], `실데이터를 불러오지 못해 목업으로 보여줍니다 (${e.message}).`); }
  };
}
