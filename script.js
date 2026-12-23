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
  let ws=null, running=false, ticks=[], seq=0;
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
    if(ticks.length>=15){
      const contract=$("contract").value;
      // Matches ticket: longest-missing digit. Differs ticket: avoid most frequent digit.
      const pick=contract==="Matches"?missing.indexOf(Math.max(...missing)):hot;
      $("signalDigit").textContent=pick; window.__pickMissing=missing[pick];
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
    ws=new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
    ws.onopen=()=>{
      ws.send(JSON.stringify({ticks:sym,subscribe:1,req_id:2}));
    };
    ws.onmessage=e=>{
      const m=JSON.parse(e.data);
      const push=q=>{
        const s=Number(q).toFixed(2); const last=parseInt(s.slice(-1),10);
        if(!isNaN(last)){ticks.push(last); if(ticks.length>1000)ticks.shift();}
        $("price").textContent=Number(q).toFixed(2);
      };
      if(m.history&&m.history.prices){m.history.prices.forEach(push);$("status").textContent="● Live data connected";}
      if(m.tick){push(m.tick.quote);$("status").textContent="● Live data connected";window.__lastDigit=ticks[ticks.length-1];seq++; window.__tickSeq=seq;}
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

// ---- Deriv API connect + buy (token stays in browser) ----
(function(){
  const $=id=>document.getElementById(id);
  if(!$("connectApi"))return;
  let tws=null, authorized=false;
  const saved=localStorage.getItem("deriv_token");
  if(saved)$("apiToken").value=saved;
  $("connectApi").onclick=async()=>{
    const token=$("apiToken").value.trim();
    const appId=$("appId").value.trim();
    let acct=$("accountId").value.trim();
    if(!token||!appId){$("accountInfo").textContent="Paste App ID and API token first";return;}
    localStorage.setItem("deriv_token",token);
    $("accountInfo").textContent="Connecting…";
    let url;
    try{
      if(!acct){
        const ar=await fetch("https://api.derivws.com/trading/v1/options/accounts",{headers:{"Authorization":"Bearer "+token,"Deriv-App-ID":appId}});
        const aj=await ar.json();
        const list=(aj&&aj.data)||aj.accounts||[];
        const demo=list.find(a=>a.is_virtual||a.account_type==="demo"||/^(DOT|VRTC)/.test(String(a.account_id||a.loginid||"")))||list[0];
        if(!demo){$("accountInfo").textContent="Accounts error: "+JSON.stringify(aj).slice(0,220);return;}
        acct=demo.account_id||demo.loginid||demo.id;
        $("accountId").value=acct;
      }
      const r=await fetch(`https://api.derivws.com/trading/v1/options/accounts/${acct}/otp`,{method:"POST",headers:{"Authorization":"Bearer "+token,"Deriv-App-ID":appId}});
      const j=await r.json();
      if(!(j&&j.data&&j.data.url)){$("accountInfo").textContent="OTP error: "+JSON.stringify(j).slice(0,220);return;}
      url=j.data.url;
    }catch(err){$("accountInfo").textContent="Connection error: "+err.message;return;}
    tws=new WebSocket(url);
    tws.onopen=()=>{
      authorized=true;
      $("accountInfo").textContent="Connected: "+acct+" — verify DEMO in Deriv before buying";
      $("buyBtn").disabled=false;
      tws.send(JSON.stringify({balance:1,subscribe:1}));
    };
    tws.onmessage=e=>{
      const m=JSON.parse(e.data);
      if(m.error){$("tradeResult").textContent="Error: "+m.error.message;return;}
      if(m.balance)$("accountInfo").textContent="Connected: "+acct+" · Balance "+m.balance.balance+" "+m.balance.currency;
      if(m.buy)$("tradeResult").textContent=`Bought: contract ${m.buy.contract_id} · cost ${m.buy.buy_price} · payout ${m.buy.payout}`;
    };
    tws.onerror=()=>{$("accountInfo").textContent="Connection error";};
  };
  $("buyBtn").onclick=()=>{
    if(!authorized||!tws)return;
    const digit=$("signalDigit").textContent;
    if(!/^[0-9]$/.test(digit)){$("tradeResult").textContent="Wait for live analysis ticket digit first";return;}
    const contract=$("contract").value;
    const stake=parseFloat($("stake").value), dur=parseInt($("ticksDur").value,10);
    if(!confirm(`Buy ${contract} digit ${digit}, stake $${stake}, ${dur} tick(s)? Check demo account first.`))return;
    tws.send(JSON.stringify({buy:1,price:stake,parameters:{
      amount:stake,basis:"stake",
      contract_type:contract==="Matches"?"DIGITMATCH":"DIGITDIFF",
      currency:"USD",duration:dur,duration_unit:"t",
      symbol:$("symbol").value,barrier:digit
    }}));
    $("tradeResult").textContent="Sending buy…";
  };
})();

// ---- 10-second entry countdown (like the video) ----
(function(){
  const el=document.getElementById("countdown");
  if(!el)return;
  let n=10;
  setInterval(()=>{
    const digit=document.getElementById("signalDigit").textContent;
    if(!/^[0-9]$/.test(digit)){el.textContent="Collecting ticks…";return;}
    if(n>0){el.textContent="Enter in "+n+"s";el.classList.remove("enter");n--;}
    else{
      el.textContent="ENTER NOW — digit "+digit;
      el.classList.add("enter");
      if(navigator.vibrate)navigator.vibrate(200);
      n=10;
    }
  },1000);
})();

// ---- Professional win-rate paper tester ----
(function(){
  const $=id=>document.getElementById(id);
  if(!$("statsBox"))return;
  let total=0,wins=0,streak=0,pending=null,lastTick=-1,rTotal=0,rWins=0,lastContract=null;
  function show(){
    $("stTotal").textContent=total;
    $("stWins").textContent=wins;
    $("stRate").textContent=total?Math.round(wins/total*100)+"%":"–";
    $("stStreak").textContent=(streak>0?"W":"L")+Math.abs(streak);
    $("ruleStats").textContent=`Your rule (Matches, missing 35+): ${rTotal} signals · ${rWins} wins · ${rTotal?Math.round(rWins/rTotal*100)+"%":"–"}`;
  }
  $("stReset").onclick=()=>{total=wins=streak=rTotal=rWins=0;pending=null;$("stHistory").innerHTML="";show();};
  setInterval(()=>{
    const cur=$("contract").value;
    if(lastContract&&cur!==lastContract){total=wins=streak=rTotal=rWins=0;pending=null;$("stHistory").innerHTML="";show();}
    lastContract=cur;
    const cd=$("countdown").textContent;
    const digit=$("signalDigit").textContent;
    if(cd.startsWith("ENTER NOW")&&/^[0-9]$/.test(digit)&&!pending){
      pending={digit:parseInt(digit,10),contract:$("contract").value,atTick:window.__tickSeq||0,missing:window.__pickMissing||0};
    }
    if(pending&&(window.__tickSeq||0)>pending.atTick&&window.__lastDigit!==undefined){
      const hit=window.__lastDigit===pending.digit;
      const win=pending.contract==="Matches"?hit:!hit;
      total++; if(win)wins++;
      if(pending.contract==="Matches"&&pending.missing>=35){rTotal++; if(win)rWins++;}
      streak=win?(streak>0?streak+1:1):(streak<0?streak-1:-1);
      const tag=document.createElement("i");
      tag.className=win?"w":"l";
      tag.textContent=(win?"WIN ":"LOSS ")+pending.contract+" "+pending.digit+"→"+window.__lastDigit;
      $("stHistory").prepend(tag);
      while($("stHistory").children.length>20)$("stHistory").lastChild.remove();
      pending=null; show();
    }
  },300);
  show();
})();
