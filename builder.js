"use strict";

// CourtPicks parlay workspace. All displayed props come from analyzed ESPN game logs.
(function CourtPicksBuilder(){
  const q=(selector,root=document)=>root.querySelector(selector);
  const safe=value=>typeof escapeHTML==="function"?escapeHTML(value):String(value??"");
  const money=value=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",maximumFractionDigits:2}).format(value);
  let search="",market="all",team="all",game="all",group="none",minimum=0,sort="rate";
  let stake=Number(localStorage.getItem("cp_stake")||100);
  let targetOdds=Number(localStorage.getItem("cp_target_odds")||0);

  function number(value){const n=Number(value);return Number.isFinite(n)?n:null;}
  function rate(item,side){return number(side==="UNDER"?item.underRate:item.hitRate);}
  function getRows(){
    if(!Array.isArray(bestPicks))return [];
    return bestPicks.map((item,index)=>({...item,_index:index}))
      .filter(item=>item.slateDate===selectedDate)
      .filter(item=>item.player&&item.market&&number(item.line)!==null)
      .filter(item=>rate(item,"OVER")!==null||rate(item,"UNDER")!==null);
  }
  function markets(rows){
    const values=[...new Set(rows.map(item=>String(item.market)))].sort();
    return values;
  }
  function teams(rows){
    return [...new Set(rows.map(item=>item.team).filter(Boolean))].sort();
  }
  function filteredRows(){
    let rows=getRows();
    if(search)rows=rows.filter(item=>([item.player,item.market,item.team,item.opponent].filter(Boolean).join(" ")).toLowerCase().includes(search));
    if(market!=="all")rows=rows.filter(item=>String(item.market).toLowerCase().includes(market));
    if(team!=="all")rows=rows.filter(item=>(item.team||"")===team);
    if(game!=="all")rows=rows.filter(item=>((item.team||"")+" vs "+(item.opponent||""))===game);
    if(minimum)rows=rows.filter(item=>Math.max(rate(item,"OVER")??0,rate(item,"UNDER")??0)>=minimum);
    rows.sort((a,b)=>{
      if(sort==="sample")return (number(b.sample)||0)-(number(a.sample)||0);
      if(sort==="player")return String(a.player).localeCompare(String(b.player));
      if(sort==="average")return (number(b.average)||0)-(number(a.average)||0);
      return Math.max(rate(b,"OVER")??0,rate(b,"UNDER")??0)-Math.max(rate(a,"OVER")??0,rate(a,"UNDER")??0);
    });
    return rows;
  }
  function renderFilters(rows){
    const marketSelect=q("#cpb-market"),teamSelect=q("#cpb-team"),gameSelect=q("#cpb-game");
    if(marketSelect){
      const current=market;
      marketSelect.innerHTML='<option value="all">All markets</option>'+markets(rows).map(value=>'<option value="'+safe(value.toLowerCase())+'">'+safe(value)+'</option>').join("");
      marketSelect.value=markets(rows).some(value=>value.toLowerCase()===current)?current:"all";
      market=marketSelect.value;
    }
    if(teamSelect){
      const current=team;
      teamSelect.innerHTML='<option value="all">All teams</option>'+teams(rows).map(value=>'<option value="'+safe(value)+'">'+safe(value)+'</option>').join("");
      teamSelect.value=teams(rows).includes(current)?current:"all";
      team=teamSelect.value;
    }
    if(gameSelect){
      const current=game;
      const games=[...new Set(rows.filter(item=>item.team&&item.opponent).map(item=>item.team+" vs "+item.opponent))].sort();
      gameSelect.innerHTML='<option value="all">All games</option>'+games.map(value=>'<option value="'+safe(value)+'">'+safe(value)+'</option>').join("");
      gameSelect.value=games.includes(current)?current:"all";
      game=gameSelect.value;
    }
  }
  function renderBoard(){
    const area=q("#cpb-board");if(!area)return;
    const all=getRows();renderFilters(all);
    const rows=filteredRows();
    const count=q("#cpb-count");if(count)count.textContent=rows.length+" props · "+all.length+" total";
    if(!rows.length){
      area.innerHTML='<div class="cpb-empty"><strong>No analyzed props for '+safe(formatDate(selectedDate))+' PHT.</strong><p>To add real selections, open Player Props, choose a team and player, load the ESPN game log, enter the actual market line, then analyze it. The board never creates player names or sportsbook lines.</p><button class="cta" type="button" data-go="props">OPEN PLAYER PROPS <span>→</span></button></div>';
      return;
    }
    const card=item=>{
      const over=rate(item,"OVER"),under=rate(item,"UNDER");
      return '<article class="cpb-prop-card"><div class="cpb-prop-main"><div class="cpb-prop-title"><strong>'+safe(item.player)+'</strong><span>'+safe(item.team||"NBA")+(item.opponent?" vs "+safe(item.opponent):"")+'</span></div><div class="cpb-prop-line">'+safe(item.market)+' <b>'+safe(item.line)+'</b></div><div class="cpb-prop-meta"><span>'+safe(item.sample)+' games</span><span>Avg '+safe(item.average??"—")+'</span><span>Median '+safe(item.median??"—")+'</span></div></div><div class="cpb-prop-actions"><button type="button" data-cpb-add="'+item._index+'" data-side="OVER" '+(over===null?"disabled":"")+'><b>OVER</b><strong>'+(over===null?"—":over.toFixed(1)+"%")+'</strong></button><button type="button" data-cpb-add="'+item._index+'" data-side="UNDER" '+(under===null?"disabled":"")+'><b>UNDER</b><strong>'+(under===null?"—":under.toFixed(1)+"%")+'</strong></button></div></article>';
    };
    if(group==="none")area.innerHTML=rows.map(card).join("");
    else{
      const buckets=new Map();
      rows.forEach(item=>{
        const key=group==="game"?(item.team&&item.opponent?item.team+" vs "+item.opponent:"Game not linked"):group==="team"?(item.team||"Team not listed"):item.market;
        buckets.set(key,[...(buckets.get(key)||[]),item]);
      });
      area.innerHTML=[...buckets.entries()].map(([name,items])=>'<section class="cpb-group"><h4>'+safe(name)+' <span>'+items.length+'</span></h4>'+items.map(card).join("")+'</section>').join("");
    }
  }
  function americanToDecimal(value){
    const odds=number(value);
    if(odds===null||odds===0)return null;
    return odds>0?1+odds/100:1+100/Math.abs(odds);
  }
  function renderSlip(){
    const area=q("#cpb-slip");if(!area)return;
    const legs=Array.isArray(slip)?slip:[];
    const count=q("#cpb-leg-count");if(count)count.textContent=String(legs.length);
    if(!legs.length)area.innerHTML='<div class="cpb-slip-empty"><span>＋</span><strong>Your parlay slip is empty</strong><p>Add an OVER or UNDER selection from the researched props board.</p></div>';
    else area.innerHTML=legs.map((item,index)=>{
      const side=item.side||"OVER",hit=rate(item,side);
      return '<article class="cpb-slip-leg"><div class="cpb-slip-copy"><strong>'+safe(item.player)+'</strong><span>'+safe(item.market)+' '+safe(item.line)+' · '+side+'</span><small>Historical hit rate: '+(hit===null?"—":hit.toFixed(1)+"%")+' · '+safe(item.sample)+' games</small><label class="cpb-odds-label">YOUR SPORTSBOOK ODDS (AMERICAN)<input type="number" step="1" placeholder="e.g. -110" value="'+safe(item.americanOdds??"")+'" data-cpb-odds="'+index+'"></label></div><div class="cpb-slip-controls"><button type="button" class="'+(side==="OVER"?"selected":"")+'" data-cpb-side="'+index+'" data-side="OVER" aria-label="Set Over">O</button><button type="button" class="'+(side==="UNDER"?"selected":"")+'" data-cpb-side="'+index+'" data-side="UNDER" aria-label="Set Under">U</button><button type="button" class="remove" data-cpb-remove="'+index+'" aria-label="Remove selection">×</button></div></article>';
    }).join("");
    updatePayout();
  }
  function updatePayout(){
    let combined=1,valid=slip.length>0;
    for(const leg of slip){const dec=americanToDecimal(leg.americanOdds);if(dec===null){valid=false;break;}combined*=dec;}
    const decimal=q("#cpb-combined"),profit=q("#cpb-profit"),payout=q("#cpb-payout"),target=q("#cpb-target-status");
    if(decimal)decimal.textContent=valid?combined.toFixed(2)+"x":"—";
    if(profit)profit.textContent=valid?money(stake*(combined-1)):"—";
    if(payout)payout.textContent=valid?money(stake*combined):"—";
    if(target)target.textContent=targetOdds>0?(valid?(combined>=targetOdds?"Target reached":"Below target"):"Add odds to every leg"):"No target set";
  }
  function persist(){
    if(typeof saveResearch==="function")saveResearch();
    try{localStorage.setItem("cp_stake",String(stake));localStorage.setItem("cp_target_odds",String(targetOdds));}catch{}
  }
  function addLeg(index,side){
    const source=bestPicks[index];if(!source)return;
    const duplicate=slip.some(item=>item.player===source.player&&item.market===source.market&&String(item.line)===String(source.line));
    if(duplicate){const note=q("#cpb-note");if(note)note.textContent="Already in your slip. Change its side or remove it first.";return;}
    slip.push({...source,side,americanOdds:"",id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7)});
    history.push({...source,side,result:"PENDING",id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7)});
    persist();
    const note=q("#cpb-note");if(note)note.textContent=source.player+" "+side+" added.";
    renderSlip();renderHistory?.();
  }
  function copySlip(){
    const lines=["COURTPICKS PARLAY RESEARCH",...slip.map((item,index)=>(index+1)+". "+item.player+" — "+item.market+" "+item.line+" "+item.side+" | odds: "+(item.americanOdds||"not entered")),"Stake: "+stake];
    const text=lines.join("\n");
    const note=q("#cpb-note");
    if(navigator.clipboard?.writeText){navigator.clipboard.writeText(text).then(()=>{if(note)note.textContent="Parlay copied to clipboard."}).catch(()=>{if(note)note.textContent="Clipboard unavailable in this browser."});}
    else if(note)note.textContent="Clipboard is not supported in this browser.";
  }
  function mount(){
    const page=q("#parlay");if(!page||q("#cpb-builder"))return;
    const legacy=page.querySelector(":scope > .panel");if(legacy)legacy.hidden=true;
    const panel=document.createElement("section");panel.id="cpb-builder";panel.className="cpb-layout";
    panel.innerHTML=
      '<div class="cpb-board-column"><div class="cpb-heading"><div><small>NBA PLAYER PROP RESEARCH</small><h3>Build your parlay</h3><p>Browse only props analyzed from readable ESPN player game logs. Add your real sportsbook odds manually for a payout estimate.</p></div><span class="cpb-live-tag">VERIFIED PLAYER LOGS</span></div>'+
      '<div class="cpb-datebar"><button type="button" class="cpb-date-arrow" data-cpb-date="-1" aria-label="Previous date">‹</button><label>GAME DATE (PHT)<input type="date" id="cpb-date" value="'+safe(selectedDate)+'"></label><button type="button" class="cpb-date-arrow" data-cpb-date="1" aria-label="Next date">›</button><button type="button" id="cpb-date-today">TODAY</button></div>'+
      '<div class="cpb-filters"><input id="cpb-search" type="search" placeholder="Search player, team, market…"><select id="cpb-game"><option value="all">All games</option></select><select id="cpb-market"><option value="all">All markets</option></select><select id="cpb-team"><option value="all">All teams</option></select><select id="cpb-hit"><option value="0">Any hit rate</option><option value="55">55%+</option><option value="65">65%+</option><option value="75">75%+</option></select><select id="cpb-sort"><option value="rate">Best hit rate</option><option value="sample">Largest sample</option><option value="average">Highest average</option><option value="player">Player A–Z</option></select><select id="cpb-group"><option value="none">No grouping</option><option value="game">Group by game</option><option value="market">Group by market</option><option value="team">Group by team</option></select></div>'+
      '<div class="cpb-board-heading"><strong>Available researched props</strong><span id="cpb-count">0 props</span></div><div id="cpb-board"></div></div>'+
      '<aside class="cpb-slip-column"><div class="cpb-slip-head"><div><small>YOUR SELECTIONS</small><h3>Parlay slip <span id="cpb-leg-count">0</span></h3></div><button type="button" id="cpb-clear">CLEAR ALL</button></div><div id="cpb-slip"></div><div class="cpb-calculator"><div class="cpb-calc-grid"><label>STAKE (PHP)<input id="cpb-stake" type="number" min="1" step="1" value="'+safe(stake)+'"></label><label>TARGET DECIMAL ODDS<input id="cpb-target" type="number" min="1.01" step="0.01" placeholder="e.g. 5.00" value="'+(targetOdds||"")+'"></label></div><div class="cpb-total"><div><small>COMBINED ODDS</small><strong id="cpb-combined">—</strong></div><div><small>EST. PAYOUT</small><strong id="cpb-payout">—</strong></div><div><small>EST. PROFIT</small><strong id="cpb-profit">—</strong></div></div><p id="cpb-target-status">Enter American odds for every selection to calculate.</p></div><div class="cpb-slip-buttons"><button type="button" id="cpb-copy">COPY SLIP</button><button type="button" id="cpb-clear-bottom">CLEAR SLIP</button></div><p id="cpb-note" class="cpb-note">Enter the odds shown by your sportsbook. Calculations use those manually entered prices.</p><div class="cpb-disclaimer"><strong>Research & estimate only</strong><p>Historical hit rates are not predictions. Odds and payouts are estimates from the prices you enter; CourtPicks does not place bets.</p></div><button type="button" class="cta cpb-research-link" data-go="props">RESEARCH ANOTHER PLAYER →</button></aside>';
    const heading=page.querySelector(":scope > .section-title");if(heading)heading.after(panel);else page.prepend(panel);
    q("#cpb-search").addEventListener("input",event=>{search=event.target.value.trim().toLowerCase();renderBoard();});
    q("#cpb-market").addEventListener("change",event=>{market=event.target.value;renderBoard();});
    q("#cpb-team").addEventListener("change",event=>{team=event.target.value;renderBoard();});
    q("#cpb-game").addEventListener("change",event=>{game=event.target.value;renderBoard();});
    q("#cpb-hit").addEventListener("change",event=>{minimum=Number(event.target.value);renderBoard();});
    q("#cpb-sort").addEventListener("change",event=>{sort=event.target.value;renderBoard();});
    q("#cpb-group").addEventListener("change",event=>{group=event.target.value;renderBoard();});
    q("#cpb-date").addEventListener("change",event=>{if(event.target.value){selectedDate=event.target.value;refreshDate();}});
    q("#cpb-date-today").addEventListener("click",()=>{selectedDate=typeof dateInZone==="function"?dateInZone(new Date(),"Asia/Manila"):new Date().toISOString().slice(0,10);refreshDate();});
    panel.addEventListener("click",event=>{
      const date=event.target.closest("[data-cpb-date]");if(date){selectedDate=shiftDate(selectedDate,Number(date.dataset.cpbDate));refreshDate();return;}
      const add=event.target.closest("[data-cpb-add]");if(add){addLeg(Number(add.dataset.cpbAdd),add.dataset.side);return;}
      const remove=event.target.closest("[data-cpb-remove]");if(remove){slip.splice(Number(remove.dataset.cpbRemove),1);persist();renderSlip();return;}
      const side=event.target.closest("[data-cpb-side]");if(side){const item=slip[Number(side.dataset.cpbSide)];if(item){item.side=side.dataset.side;persist();renderSlip();}return;}
      if(event.target.closest("#cpb-clear,#cpb-clear-bottom")){if(slip.length&&!confirm("Clear all selections from your parlay slip?"))return;slip=[];persist();renderSlip();const note=q("#cpb-note");if(note)note.textContent="Slip cleared.";return;}
      if(event.target.closest("#cpb-copy")){copySlip();}
    });
    panel.addEventListener("input",event=>{
      const odds=event.target.closest("[data-cpb-odds]");
      if(odds){const item=slip[Number(odds.dataset.cpbOdds)];if(item){item.americanOdds=odds.value===""?"":Number(odds.value);persist();updatePayout();}return;}
      if(event.target.id==="cpb-stake"){stake=Math.max(0,Number(event.target.value)||0);persist();updatePayout();}
      if(event.target.id==="cpb-target"){targetOdds=Math.max(0,Number(event.target.value)||0);persist();updatePayout();}
    });
    renderBoard();renderSlip();
  }
  function refreshDate(){
    const date=q("#cpb-date");if(date)date.value=selectedDate;
    if(typeof setScheduleDate==="function")setScheduleDate(selectedDate);
    renderBoard();
  }
  document.addEventListener("DOMContentLoaded",()=>{
    mount();
    document.addEventListener("change",event=>{if(event.target.matches(".cp-date-input")){selectedDate=event.target.value;const date=q("#cpb-date");if(date)date.value=selectedDate;renderBoard();}});
  });
})();