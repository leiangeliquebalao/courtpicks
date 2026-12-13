"use strict";

// CourtPicks research-first parlay builder.
// Uses only player props manually analyzed from readable ESPN game logs.
(function initCourtPicksBuilder(){
  const $b = (selector, root=document) => root.querySelector(selector);
  const esc = value => typeof escapeHTML === "function" ? escapeHTML(value) : String(value ?? "");
  let searchText = "";
  let marketFilter = "all";
  let hitFilter = 0;
  let sortMode = "rate";

  function currentProps(){
    if (!Array.isArray(bestPicks)) return [];
    return bestPicks.map((item,index)=>({...item,_index:index}))
      .filter(item=>item.slateDate===selectedDate)
      .filter(item=>Number.isFinite(Number(item.hitRate)) || Number.isFinite(Number(item.underRate)));
  }
  function rates(item){
    return {over:Number(item.hitRate)||0,under:Number(item.underRate)||0};
  }
  function renderBoard(){
    const area=$b("#cpb-board");
    if(!area)return;
    let rows=currentProps();
    if(searchText) rows=rows.filter(item=>(item.player+" "+item.market).toLowerCase().includes(searchText));
    if(marketFilter!=="all") rows=rows.filter(item=>String(item.market).toLowerCase().includes(marketFilter));
    if(hitFilter) rows=rows.filter(item=>Math.max(rates(item).over,rates(item).under)>=hitFilter);
    rows.sort((a,b)=>{
      if(sortMode==="sample")return Number(b.sample)-Number(a.sample);
      if(sortMode==="player")return String(a.player).localeCompare(String(b.player));
      return Math.max(rates(b).over,rates(b).under)-Math.max(rates(a).over,rates(a).under);
    });
    const count=$b("#cpb-count");
    if(count)count.textContent=rows.length+" researched props";
    if(!rows.length){
      area.innerHTML='<div class="cpb-empty"><strong>No researched props for '+esc(formatDate(selectedDate))+' PHT.</strong><p>Load a real player game log and analyze a prop in Player Props. Only saved, readable player data appears here—no generated names or made-up lines.</p><button class="cta" type="button" data-go="props">OPEN PLAYER PROPS →</button></div>';
      return;
    }
    area.innerHTML=rows.map(item=>{
      const r=rates(item);
      return '<article class="cpb-prop-card"><div class="cpb-prop-main"><div><strong>'+esc(item.player)+'</strong><span>'+esc(item.market)+' · Line '+esc(item.line)+'</span></div><div class="cpb-prop-meta"><span>'+esc(item.sample)+' games</span><span>Avg '+esc(item.average)+'</span><span>Median '+esc(item.median)+'</span></div></div><div class="cpb-prop-actions"><button type="button" data-cpb-add="'+item._index+'" data-side="OVER"><b>OVER</b><strong>'+r.over.toFixed(1)+'%</strong></button><button type="button" data-cpb-add="'+item._index+'" data-side="UNDER"><b>UNDER</b><strong>'+r.under.toFixed(1)+'%</strong></button></div></article>';
    }).join("");
  }
  function renderSlip(){
    const area=$b("#cpb-slip");
    if(!area)return;
    const legs=Array.isArray(slip)?slip:[];
    const count=$b("#cpb-leg-count");
    if(count)count.textContent=String(legs.length);
    if(!legs.length){
      area.innerHTML='<div class="cpb-slip-empty"><span>＋</span><strong>Your parlay slip is empty</strong><p>Add a researched OVER or UNDER selection from the props board.</p></div>';
      return;
    }
    area.innerHTML=legs.map((item,index)=>{
      const side=item.side||"SIDE NOT SET";
      const rate=item.side==="UNDER"?item.underRate:item.hitRate;
      return '<article class="cpb-slip-leg"><div class="cpb-slip-copy"><strong>'+esc(item.player)+'</strong><span>'+esc(item.market)+' '+esc(item.line)+' · '+esc(side)+'</span><small>Historical hit rate: '+esc(rate??"—")+'% · '+esc(item.sample)+' games</small></div><div class="cpb-slip-controls">'+
        '<button type="button" class="'+(item.side==="OVER"?"selected":"")+'" data-cpb-side="'+index+'" data-side="OVER">O</button><button type="button" class="'+(item.side==="UNDER"?"selected":"")+'" data-cpb-side="'+index+'" data-side="UNDER">U</button><button type="button" class="remove" data-cpb-remove="'+index+'" aria-label="Remove selection">×</button></div></article>';
    }).join("");
  }
  function refresh(){renderBoard();renderSlip();}
  function addLeg(index,side){
    const source=bestPicks[index];
    if(!source)return;
    const duplicate=slip.some(item=>item.player===source.player&&item.market===source.market&&String(item.line)===String(source.line));
    if(duplicate){const note=$b("#cpb-note");if(note)note.textContent="That player and market are already in your slip.";return;}
    const item={...source,side,id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7)};
    slip.push(item);
    history.push({...item});
    saveResearch();
    const note=$b("#cpb-note");if(note)note.textContent=source.player+" "+side+" added to your slip.";
    refresh();
  }
  function mount(){
    const page=$b("#parlay");
    if(!page||$b("#cpb-builder"))return;
    const legacyPanel=page.querySelector(":scope > .panel");
    if(legacyPanel)legacyPanel.hidden=true;
    const panel=document.createElement("section");
    panel.id="cpb-builder";
    panel.className="cpb-layout";
    panel.innerHTML=
      '<div class="cpb-board-column"><div class="cpb-heading"><div><small>NBA PLAYER PROP RESEARCH</small><h3>Build your parlay</h3><p>Choose a side using historical player results. These are research signals, not live sportsbook odds.</p></div><span class="cpb-live-tag">ESPN GAME LOGS</span></div>'+
      '<div class="cpb-filters"><input id="cpb-search" type="search" placeholder="Search players or markets…"><select id="cpb-market"><option value="all">All markets</option><option value="points">Points</option><option value="rebounds">Rebounds</option><option value="assists">Assists</option><option value="3-pointers">3-pointers</option><option value="pra">PRA</option></select><select id="cpb-hit"><option value="0">Any hit rate</option><option value="55">55%+</option><option value="65">65%+</option><option value="75">75%+</option></select><select id="cpb-sort"><option value="rate">Best hit rate</option><option value="sample">Largest sample</option><option value="player">Player A–Z</option></select></div>'+
      '<div class="cpb-board-heading"><strong>Suggested props</strong><span id="cpb-count">0 researched props</span></div><div id="cpb-board"></div></div>'+
      '<aside class="cpb-slip-column"><div class="cpb-slip-head"><div><small>YOUR SELECTIONS</small><h3>Parlay slip <span id="cpb-leg-count">0</span></h3></div><button type="button" id="cpb-clear">CLEAR</button></div><div id="cpb-slip"></div><p id="cpb-note" class="cpb-note">Select OVER or UNDER on a researched prop to add it here.</p><div class="cpb-disclaimer"><strong>Odds & payout unavailable</strong><p>Sportsbook lines and prices are not connected. CourtPicks will not invent combined odds, payouts, or betting recommendations.</p></div><button type="button" class="cta cpb-research-link" data-go="props">RESEARCH ANOTHER PLAYER →</button></aside>';
    page.prepend(panel);
    $b("#cpb-search").addEventListener("input",event=>{searchText=event.target.value.trim().toLowerCase();renderBoard();});
    $b("#cpb-market").addEventListener("change",event=>{marketFilter=event.target.value;renderBoard();});
    $b("#cpb-hit").addEventListener("change",event=>{hitFilter=Number(event.target.value);renderBoard();});
    $b("#cpb-sort").addEventListener("change",event=>{sortMode=event.target.value;renderBoard();});
    $b("#cpb-clear").addEventListener("click",()=>{slip=[];saveResearch();const note=$b("#cpb-note");if(note)note.textContent="Your slip has been cleared.";renderSlip();});
    panel.addEventListener("click",event=>{
      const add=event.target.closest("[data-cpb-add]");
      if(add){addLeg(Number(add.dataset.cpbAdd),add.dataset.side);return;}
      const remove=event.target.closest("[data-cpb-remove]");
      if(remove){slip.splice(Number(remove.dataset.cpbRemove),1);saveResearch();renderSlip();return;}
      const side=event.target.closest("[data-cpb-side]");
      if(side){const item=slip[Number(side.dataset.cpbSide)];if(item){item.side=side.dataset.side;saveResearch();renderSlip();}}
    });
    refresh();
  }
  document.addEventListener("DOMContentLoaded",()=>{
    mount();
    document.addEventListener("change",event=>{if(event.target.matches(".cp-date-input"))refresh();});
    document.addEventListener("click",event=>{
      if(event.target.closest("[data-cp-date-step],.cp-date-search"))refresh();
      if(event.target.closest("#cp-analyze,#cp-add"))refresh();
    });
    document.addEventListener("input",event=>{if(event.target.matches("#cp-line"))return;});
  });
})();
