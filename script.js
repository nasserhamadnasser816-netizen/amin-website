document.getElementById("year").textContent = new Date().getFullYear();
function tick(){
  const el=document.getElementById("clock");
  if(el) el.textContent=new Date().toLocaleTimeString("en-GB",{timeZone:"Asia/Muscat",hour:"2-digit",minute:"2-digit",second:"2-digit"});
}
tick(); setInterval(tick,1000);

// ---- Digit Analyzer (Deriv public ticks) ----
(function(){
  const $=id=>document.getElementById(id);
  if(!$("toggle")) return;
  let ws=null, running=false, ticks=[];
  const digitsEl=$("digits");
  function render(){
    const counts=Array(10).fill(0), missing=Array(10).fill(0);
    ticks.forEach(t=>counts[t]++);
    for(let dgt=0;dgt<10;dgt++){let m=0;for(let i=ticks.length-1;i>=0;i--){if(ticks[i]===dgt)break;m++;}missing[dgt]=m;}
    const total=Math.max(ticks.length,1);
    const hot=counts.indexOf(Math.max(...counts)), cold=counts.indexOf(Math.min(...counts));
    digitsEl.innerHTML=counts.map((c,dgt)=>{
      const pct=(c/total*100).toFixed(1);
      return `<div class="digit ${dgt===hot?'hot':dgt===cold?'cold':''}"><b>${dgt}</b><span>${pct}% · missing ${missing[dgt]}</span><div class="bar"><i style="width:${Math.min(pct*4,100)}%"></i></div></div>`;
    }).join("");
    if(ticks.length>=30){
      const contract=$("contract").value;
      // Matches ticket: longest-missing digit. Differs ticket: avoid most frequent digit.
      const pick=contract==="Matches"?missing.indexOf(Math.max(...missing)):hot;
      $("signalDigit").textContent=pick;
      $("signalText").textContent=contract==="Matches"
        ? `Ticket: MATCHES digit ${pick} — missing ${missing[pick]} ticks, appeared ${counts[pick]} times in last ${ticks.length}. Random, not a guarantee.`
        : `Ticket: DIFFERS digit ${pick} — most frequent lately (${counts[pick]} of ${ticks.length}), so next tick differing is the ~90% side. One loss still wipes many wins.`;
      $("trend").textContent=`Ticks collected: ${ticks.length} · Hottest digit ${hot} · Coldest digit ${cold} · Signal strength: ${ticks.length<100?'Building':ticks.length<300?'Medium':'Strong sample'}`;
    }
  }
  function connect(){
    const sym=$("symbol").value;
    ticks=[]; render();
    $("status").textContent="Connecting to live Deriv ticks…";
    ws=new WebSocket("wss://ws.derivws.com/websockets/v3?app_id=1089");
    ws.onopen=()=>{
      ws.send(JSON.stringify({ticks_history:sym,count:500,end:"latest",style:"ticks"}));
      ws.send(JSON.stringify({ticks:sym,subscribe:1}));
    };
    ws.onmessage=e=>{
      const m=JSON.parse(e.data);
      const push=q=>{
        const s=String(q); const last=parseInt(s.replace(/[^0-9]/g,"").slice(-1),10);
        if(!isNaN(last)){ticks.push(last); if(ticks.length>1000)ticks.shift();}
        $("price").textContent=q;
      };
      if(m.history&&m.history.prices){m.history.prices.forEach(push);$("status").textContent="● Live data connected";}
      if(m.tick){push(m.tick.quote);$("status").textContent="● Live data connected";}
      render();
    };
    ws.onerror=()=>{$("status").textContent="Connection error — press START again";};
    ws.onclose=()=>{if(running)$("status").textContent="Disconnected";};
  }
  $("toggle").onclick=()=>{
    running=!running;
    $("toggle").textContent=running?"STOP ANALYSIS":"START ANALYSIS";
    $("toggle").classList.toggle("stop",running);
    if(running)connect(); else if(ws)ws.close();
  };
  $("symbol").onchange=()=>{if(running){if(ws)ws.close();connect();}};
  $("contract").onchange=render;
  $("matchesBtn").onclick=()=>{$("contract").value="Matches";render();};
  $("differsBtn").onclick=()=>{$("contract").value="Differs";render();};
  render();
})();
