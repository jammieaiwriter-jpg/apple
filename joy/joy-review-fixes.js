(function(){
  'use strict';
  var VERSION = 'v26-numrepeat-20261222';
  if (window.__joyReviewFixVersion === VERSION) return;
  window.__joyReviewFixVersion = VERSION;

  function ready(fn){
    if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, {once:true});
    else fn();
  }
  function injectStyle(){
    if(document.getElementById('joy-review-fix-style')) return;
    var st=document.createElement('style');
    st.id='joy-review-fix-style';
    st.textContent='.bpmf{font-size:18px;line-height:1.7;color:#145a51;font-weight:800;margin:4px 0 10px}.sound-target{font-size:clamp(30px,8vw,48px);font-weight:950;color:#145a51;margin:10px 0}.mini-note{font-size:14px;color:#667085;margin-top:4px}.tabs{display:none!important}.joy-section-title{margin:32px 0 10px;padding-top:16px;border-top:2px solid #e7e0d2;color:#145a51;font-size:24px;font-weight:950}.joy-section-title:first-child{border-top:0;margin-top:8px}.joy-section-finish{margin:8px 0 24px;text-align:center}.joy-flow-note{color:#667085;font-size:14px;margin:-2px 0 12px}.joy-parent-card{border:2px solid #207f71;background:#f1fbf7;border-radius:12px;padding:18px;text-align:center;margin:30px 0 16px}.joy-parent-card .big{margin:0 0 8px}.joy-parent-card .next{width:100%;max-width:320px}.joy-report-status{min-height:24px;color:#145a51;font-weight:800;margin-top:10px}';
    document.head.appendChild(st);
  }

  var HOMO = {
    write:'write', right:'write',
    to:'to', too:'to', two:'to',
    i:'i', eye:'i',
    are:'are', r:'are',
    be:'be', bee:'be',
    see:'see', sea:'see',
    hear:'hear', here:'hear',
    no:'no', know:'no',
    one:'one', won:'one',
    for:'for', four:'for',
    hi:'hi', high:'hi',
    there:'there', their:'there', theyre:'there'
  };
  function canonWord(w){ return HOMO[w] || w; }
  function soundCode(word){
    var s=String(word||'').toUpperCase().replace(/[^A-Z]/g,'');
    if(!s) return '';
    var map={B:'1',F:'1',P:'1',V:'1',C:'2',G:'2',J:'2',K:'2',Q:'2',S:'2',X:'2',Z:'2',D:'3',T:'3',L:'4',M:'5',N:'5',R:'6'};
    var out=s.charAt(0), last=map[out]||'';
    for(var i=1;i<s.length && out.length<4;i++){
      var code=map[s.charAt(i)]||'';
      if(code && code!==last) out+=code;
      last=code;
    }
    return (out+'000').slice(0,4);
  }
  function editDistance(a,b){
    var row=[], i, j;
    for(i=0;i<=b.length;i++) row[i]=i;
    for(i=1;i<=a.length;i++){
      var prev=row[0]; row[0]=i;
      for(j=1;j<=b.length;j++){
        var old=row[j];
        row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a.charAt(i-1)===b.charAt(j-1)?0:1));
        prev=old;
      }
    }
    return row[b.length];
  }
  // 同一個數字連念兩次以上，辨識會黏成 22、22 22、1010，要算對；只有 11 不算（分不出 one one 和 eleven）。
  function isRepeatedNumber(expected,heard){
    return /^\d+$/.test(expected) && heard!=='' && heard!=='11' && heard.split(expected).join('')==='';
  }
  function isNearSingleWord(expected,heard){
    // 數字在 normalizeSpeech 已變成 1、2、13…，沒有字母可比近音，一定要完全一樣（one 念成 two 不能給 5 星）。
    if(/\d/.test(expected+heard)) return expected===heard;
    if(soundCode(expected)!==soundCode(heard)) return false;
    var distance=editDistance(expected,heard);
    if(distance<=Math.max(2,Math.floor(Math.max(expected.length,heard.length)/2))) return true;
    // ASR often hears a final /g/ as /k/ and also changes the vowel spelling:
    // wig -> week, big -> beak. Accept that narrow one-word failure mode.
    return /g$/.test(expected) && /k$/.test(heard) && distance<=3;
  }
  window.scoreSpeech = function(expected, heard){
    var rawE=window.normalizeSpeech(expected).split(' ').filter(Boolean);
    var rawH=window.normalizeSpeech(heard).split(' ').filter(Boolean);
    // A child is reading the displayed single word. When Apple/Google ASR picks
    // a near-homophone such as wig -> week, do not turn a good attempt into a
    // one-star result. Sentences keep the stricter word-by-word score below.
    if(rawE.length===1 && rawH.length===1 && isNearSingleWord(rawE[0],rawH[0])) return {stars:5};
    if(rawE.length===1 && isRepeatedNumber(rawE[0],rawH.join(''))) return {stars:5};
    var e=rawE.map(canonWord);
    var h=rawH.map(canonWord);
    if(!h.length) return {stars:0};
    var cur=0, matched=0;
    for(var i=0;i<e.length;i++){ var at=h.indexOf(e[i],cur); if(at!==-1){matched++;cur=at+1;} }
    var coverage=matched/Math.max(e.length,1);
    var penalty=Math.max(h.length-e.length-2,0)*0.04;
    var pct=Math.max(0,Math.min(1,coverage-penalty));
    var stars=Math.ceil(pct*5+0.25);
    if(matched===e.length) stars=5;
    if(matched===0) stars=1;
    if(stars===0&&h.length) stars=1;
    return {stars:stars};
  };

  var isRecording=false;
  function setListeningLocked(lock){
    isRecording=!!lock;
    [].forEach.call(document.querySelectorAll('button.listen'), function(b){ b.disabled=isRecording; });
  }
  window.joySetListeningLocked=setListeningLocked;
  if(typeof window.speak === 'function' && !window.speak.__joyLocked){
    var oldSpeak=window.speak;
    var lockedSpeak=function(text, role, onEnd){
      if(isRecording){ if(onEnd) setTimeout(onEnd,0); return; }
      return oldSpeak.call(this,text,role,onEnd);
    };
    lockedSpeak.__joyLocked=true;
    window.speak=lockedSpeak;
  }
  /* ===== 收音（2026-12-04 改走 Azure 辨識）=====
     iOS/iPadOS 的 webkitSpeechRecognition 同一頁只有第一次收得到音，之後都是 No speech detected
     （mic-debug.html 實測：iPad、iPhone 都重現，換三種寫法都一樣）。
     但 getUserMedia 錄音可以連續使用 → 改成自己錄音（16kHz mono WAV），送 Render 後端 /api/stt 轉 Azure 辨識。
     介面不變：rec(id, cb)，按 id-start 開始、id-stop 結束，cb(辨識文字)。 */
  var STT_URL='https://apple-bedtime-story.onrender.com/api/stt?lang=en-US';
  var STT_WARM='https://apple-bedtime-story.onrender.com/api/tts/status';
  var MAX_REC_MS=15000;
  var curRec=null;  // 目前這一句的錄音 session
  function sttWarm(){ try{ fetch(STT_WARM,{cache:'no-store'}).catch(function(){}); }catch(e){} }
  sttWarm(); setInterval(sttWarm, 10*60*1000);   // Render 免費方案會睡，開頁就叫醒、之後每 10 分鐘戳一次
  function encodeWav(chunks, inRate){
    var total=0, i, j; for(i=0;i<chunks.length;i++) total+=chunks[i].length;
    var ratio=inRate/16000, outLen=Math.floor(total/ratio), out=new Int16Array(outLen);
    var flat=new Float32Array(total), off=0;
    for(i=0;i<chunks.length;i++){ flat.set(chunks[i],off); off+=chunks[i].length; }
    for(i=0;i<outLen;i++){
      var a=Math.floor(i*ratio), b=Math.min(total,Math.floor((i+1)*ratio)), s=0, n=0;
      for(j=a;j<b;j++){ s+=flat[j]; n++; }
      var v=n?s/n:0; v=Math.max(-1,Math.min(1,v)); out[i]=v<0?v*0x8000:v*0x7fff;
    }
    var buf=new ArrayBuffer(44+out.length*2), dv=new DataView(buf);
    function str(o,s){ for(var k=0;k<s.length;k++) dv.setUint8(o+k,s.charCodeAt(k)); }
    str(0,'RIFF'); dv.setUint32(4,36+out.length*2,true); str(8,'WAVE'); str(12,'fmt ');
    dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true); dv.setUint32(24,16000,true);
    dv.setUint32(28,32000,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true); str(36,'data'); dv.setUint32(40,out.length*2,true);
    for(i=0;i<out.length;i++) dv.setInt16(44+i*2,out[i],true);
    return new Blob([buf],{type:'audio/wav'});
  }
  function sttRec(id, cb){
    var out=document.getElementById(id+'-out');
    var start=document.getElementById(id+'-start'), stop=document.getElementById(id+'-stop');
    function say(t){ if(out) out.textContent=t; }
    if(!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)){ say('此瀏覽器不能錄音。'); return; }
    if(curRec) curRec.cancel();   // 上一句沒按「念好了」就按了下一句：上一句作廢
    var s={done:false, stream:null, ctx:null, node:null, chunks:[], peak:0, timer:0};
    curRec=s;
    function release(){
      clearTimeout(s.timer);
      try{ if(s.node){ s.node.disconnect(); s.node.onaudioprocess=null; } }catch(_){}
      try{ if(s.stream) s.stream.getTracks().forEach(function(t){ t.stop(); }); }catch(_){}
      try{ if(s.ctx){ var cx=s.ctx; s.ctx=null; var pr=cx.close(); if(pr&&pr.catch) pr.catch(function(){}); } }catch(_){}
      if(curRec===s) curRec=null;
    }
    function finish(text, msg){
      if(s.done) return; s.done=true; release();
      if(start) start.disabled=false;
      if(stop){ stop.disabled=true; stop.onclick=null; }
      if(msg) say(msg);
      cb(text||'');
    }
    s.cancel=function(){ finish('', '（已換下一句）'); };
    function send(){
      if(s.done) return;
      var rate=s.ctx?s.ctx.sampleRate:48000, chunks=s.chunks, peak=s.peak;
      release();
      if(stop){ stop.disabled=true; stop.onclick=null; }
      if(!chunks.length || peak<0.02){ finish('', '⏹ 沒收到聲音，靠近一點再按一次「開始念」。'); return; }
      say('⏳ 辨識中…');
      var ctl=window.AbortController?new AbortController():null;
      var to=setTimeout(function(){ try{ ctl&&ctl.abort(); }catch(_){} }, 60000);
      fetch(STT_URL,{method:'POST',headers:{'Content-Type':'audio/wav'},body:encodeWav(chunks,rate),signal:ctl?ctl.signal:undefined})
        .then(function(r){ return r.json().then(function(j){ return {ok:r.ok,j:j}; }); })
        .then(function(res){
          clearTimeout(to);
          if(!res.ok){ finish('', '🔴 辨識服務有問題（'+(res.j&&res.j.error||'錯誤')+'），再按一次「開始念」。'); return; }
          var t=(res.j.text||'').trim();
          if(t){ say('👂 聽到：'+t); finish(t); }
          else { finish('', '👂 有聽到你念了，但聽不出字。再大聲念一次會更好！'); try{ window.__joyHeardNoText && window.__joyHeardNoText(); }catch(_){} }
        })
        .catch(function(){ clearTimeout(to); sttWarm(); finish('', '🌙 語音伺服器剛睡醒，等 30 秒再按一次「開始念」。'); });
    }
    if(start) start.disabled=true;
    if(stop){ stop.disabled=false; stop.onclick=function(){ send(); }; }
    try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(_){}
    say('🎙 開麥克風中…');
    var AC=window.AudioContext||window.webkitAudioContext;
    try{ s.ctx=new AC(); if(s.ctx.resume) s.ctx.resume(); }catch(e){ finish('', '此瀏覽器不能錄音。'); return; }
    navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}})
      .then(function(stream){
        if(s.done){ stream.getTracks().forEach(function(t){ t.stop(); }); return; }
        s.stream=stream;
        var src=s.ctx.createMediaStreamSource(stream);
        var node=s.ctx.createScriptProcessor(4096,1,1); s.node=node;
        node.onaudioprocess=function(e){
          if(s.done) return;
          var d=e.inputBuffer.getChannelData(0), c=new Float32Array(d.length), m=0;
          for(var i=0;i<d.length;i++){ c[i]=d[i]; var a=d[i]<0?-d[i]:d[i]; if(a>m) m=a; }
          s.chunks.push(c); if(m>s.peak) s.peak=m;
        };
        src.connect(node); node.connect(s.ctx.destination);
        say('🎙 錄音中…請大聲念，念完按「念好了」');
        s.timer=setTimeout(send, MAX_REC_MS);
      })
      .catch(function(e){
        finish('', (e && e.name==='NotAllowedError') ? '🔴 麥克風沒有開權限：請在網址列的「aA」或設定裡允許麥克風。' : '🔴 開不了麥克風（'+(e&&e.name||'錯誤')+'）。');
      });
  }
  if(typeof window.rec === 'function' && !window.rec.__joyLocked){
    var lockedRec=function(id, cb){
      if(curRec) curRec.cancel();   // 先結束上一句（它的回呼會解鎖），再為這一句上鎖
      try{ cardSeq++; if(cardEl) cardEl.pause(); azStop(); }catch(_){}   // 停掉正在播的真人示範音，免得錄進去
      setListeningLocked(true);
      return sttRec(id, function(text){ setListeningLocked(false); cb(text); });
    };
    lockedRec.__joyLocked=true;
    window.rec=lockedRec;
  }

  function removeTalkGame(){
    var tab=document.getElementById('tab-talkgame');
    var panel=document.getElementById('panel-talkgame');
    if(tab) tab.remove();
    if(panel) panel.remove();
    if(typeof window.switchTab === 'function' && !window.switchTab.__joyNoTalk){
      var fixed=function(t){
        var names=['dialog','vocab','phonics','grammar','wordgame'];
        if(t==='talkgame') t='dialog';
        names.forEach(function(name){
          var tb=document.getElementById('tab-'+name), pn=document.getElementById('panel-'+name);
          if(tb) tb.classList.toggle('active', t===name);
          if(pn) pn.classList.toggle('hide', t!==name);
        });
        if(t==='phonics' && window.CH && CH.phonics) CH.phonics.start();
        if(t==='grammar' && window.CH && CH.grammar) CH.grammar.start();
        if(t==='wordgame' && typeof window.wgStart==='function') window.wgStart();
      };
      fixed.__joyNoTalk=true;
      window.switchTab=fixed;
    }
  }

  function slotCue(graph,idx){
    // Show the actual spelling with one blank. A child can answer from the
    // visible word shape without needing to count positions or read a label.
    return graph.map(function(gp,i){ return i===idx ? '＿' : gp.g; }).join(' ');
  }
  function reviewGraph(ex){
    // This review activity is spelling practice: every visible slot must map
    // to one written letter, even when IPA groups several letters together.
    var letters=String(ex.w||'').replace(/[^A-Za-z]/g,'').split('');
    return letters.map(function(letter){ return {g:letter, p:letter}; });
  }
  function uniqueTiles(){
    var pool=[], seen={};
    if(typeof window.phExamples!=='function') return pool;
    window.phExamples().forEach(function(x){
      reviewGraph(x.e).forEach(function(gp){
        if(!gp.p) return;
        // The child sees only the grapheme, not its IPA metadata. Never turn
        // one visible letter into two contradictory answer buttons.
        var k=String(gp.g).toLowerCase();
        if(!seen[k]){ seen[k]=1; pool.push(gp); }
      });
    });
    return pool;
  }
  window.qPhonics=function(target){ return { mount:function(qEl,outEl,phase,settle){
    var firstTry=true;
    var graph=reviewGraph(target.e);
    if(!graph.length) graph=[{g:target.e.w,p:target.e.w}];
    var idx=Math.floor(Math.random()*graph.length);
    var answer=graph[idx];
    var answerKey=String(answer.g).toLowerCase();
    var opts=window.shuffle([answer].concat(window.shuffle(uniqueTiles().filter(function(gp){ return String(gp.g).toLowerCase()!==answerKey; })).slice(0,3))).slice(0,4);
    qEl.innerHTML='<div class="en">聽單字，選空格裡的字母</div>'
      +'<div class="sound-target">'+slotCue(graph,idx)+'</div>'
      +'<div class="mini-note">先聽清楚，再選空格裡的字母。</div>'
      +'<div class="row" style="justify-content:center"><button class="act listen" id="ph-listen">🔊 再聽一次</button></div>'
      +'<div id="ph-opts" class="game-grid">'+opts.map(function(gp,i){ return '<button class="opt" data-i="'+i+'" data-g="'+gp.g+'" data-p="'+gp.p+'">'+gp.g+'</button>'; }).join('')+'</div>';
    document.getElementById('ph-listen').onclick=function(){ window.speak(target.e.w,'together'); };
    var box=document.getElementById('ph-opts');
    box.onclick=function(e){
      var btn=e.target.closest('button[data-i]'); if(!btn||btn.disabled) return;
      var ok=(String(btn.dataset.g).toLowerCase()===answerKey);
      if(ok){
        outEl.textContent='答對了！這個音是 '+answer.g+'。';
        window.disableAll(box); window.speak(target.e.w,'together'); settle(firstTry);
      }else{
        firstTry=false;
        outEl.textContent='再聽一次，選空格裡的字母。';
        window.speak(target.e.w,'together');
      }
    };
    setTimeout(function(){ window.speak(target.e.w,'together'); },250);
  }}; };

  var BPMF={我:'ㄨㄛˇ',你:'ㄋㄧˇ',他:'ㄊㄚ',她:'ㄊㄚ',們:'ㄇㄣ˙',是:'ㄕˋ',很:'ㄏㄣˇ',好:'ㄏㄠˇ',還:'ㄏㄞˊ',可:'ㄎㄜˇ',以:'ㄧˇ',幫:'ㄅㄤ',忙:'ㄇㄤˊ',看:'ㄎㄢˋ',這:'ㄓㄜˋ',那:'ㄋㄚˋ',個:'ㄍㄜ˙',紅:'ㄏㄨㄥˊ',黃:'ㄏㄨㄤˊ',藍:'ㄌㄢˊ',綠:'ㄌㄩˋ',白:'ㄅㄞˊ',黑:'ㄏㄟ',大:'ㄉㄚˋ',小:'ㄒㄧㄠˇ',胖:'ㄆㄤˋ',瘦:'ㄕㄡˋ',開:'ㄎㄞ',心:'ㄒㄧㄣ',棒:'ㄅㄤˋ',名:'ㄇㄧㄥˊ',字:'ㄗˋ',叫:'ㄐㄧㄠˋ',什:'ㄕㄣˊ',麼:'ㄇㄜ˙',歐:'ㄡ',茲:'ㄗ',王:'ㄨㄤˊ',菲:'ㄈㄟ',尼:'ㄋㄧˊ',克:'ㄎㄜˋ',艾:'ㄞˋ',比:'ㄅㄧˇ'};
  function bopomofo(text){
    return String(text||'').split('').map(function(ch){ return BPMF[ch] || (/[,，。！？!?]/.test(ch)?' ':ch); }).join(' ').replace(/\s+/g,' ').trim();
  }
  function speakZh(text,onEnd){
    var done=false;
    function finish(){ if(done) return; done=true; if(onEnd) onEnd(); }
    try{
      window.speechSynthesis.cancel();
      var u=new SpeechSynthesisUtterance(text);
      u.lang='zh-TW'; u.rate=0.9; u.volume=1;
      u.onend=finish; u.onerror=finish;
      window.speechSynthesis.speak(u);
    }catch(e){ finish(); }
  }
  window.qGrammar=function(i){ var q=window.grammar.quiz[i]; return { mount:function(qEl,outEl,phase,settle){
    var firstTry=true;
    var p=window.promptForGrammar(q);
    var zh=q.zh||'';
    qEl.innerHTML='<div class="en">'+p+'</div>'
      +'<div class="zh">'+zh+'</div>'
      +'<div class="bpmf">'+bopomofo(zh)+'</div>'
      +'<div class="row" style="justify-content:center;margin-bottom:10px"><button class="act listen" id="gr-listen">🔊 聽題目說明</button></div>'
      +'<div class="row" id="gr-opts" style="justify-content:center">'+window.beOptions.map(function(opt){ return '<button class="opt" data-opt="'+opt+'">'+opt+'</button>'; }).join('')+'</div>';
    document.getElementById('gr-listen').onclick=function(){ speakZh(zh); };
    var box=document.getElementById('gr-opts');
    box.onclick=function(e){
      var btn=e.target.closest('button[data-opt]'); if(!btn||btn.disabled) return;
      var opt=btn.dataset.opt;
      if(opt===q.answer){
        outEl.textContent='答對了！'+q.full;
        window.disableAll(box); window.speak(q.full,'abby'); settle(firstTry);
      }else{
        firstTry=false;
        outEl.textContent='再想想看，也可以按「聽題目說明」。';
      }
    };
  }}; };

  /* ===== 一頁式完成流程與家長通知 ===== */
  // The public page only knows the notification proxy URL. Keep the Telegram
  // bot token and chat id in the proxy's server-side secrets.
  var JOY_NOTIFY_ENDPOINT=window.JOY_NOTIFY_ENDPOINT||'https://bobo-math-notify.bobo-math-grader.workers.dev';
  var completed={dialog:false,vocab:false,phonics:false,grammar:false,wordgame:false};
  var speechAttempts={dialog:0,vocab:0};
  function unitLabel(){
    var h=document.querySelector('h1');
    return (h&&h.textContent.match(/Joy\s+(?:\d+\s+)?Unit\s+\d+/i)||['Joy Unit'])[0];
  }
  function addHeading(panelId,title,note){
    var panel=document.getElementById(panelId);
    if(!panel) return;
    panel.classList.remove('hide');
    if(document.getElementById('joy-heading-'+panelId)) return;
    var h=document.createElement('h2');
    h.id='joy-heading-'+panelId; h.className='joy-section-title'; h.textContent=title;
    panel.parentNode.insertBefore(h,panel);
    if(note){ var p=document.createElement('div'); p.className='joy-flow-note'; p.textContent=note; panel.parentNode.insertBefore(p,panel); }
  }
  function markComplete(key){
    completed[key]=true;
    var button=document.getElementById('joy-finish-'+key);
    if(button){ button.disabled=true; button.textContent='這一區已完成'; }
    renderLights();
    renderParentCard();
  }
  /* 五區紅綠燈（2026-09-05）：頁面頂端固定總覽＋每區標題旁的 🔴/🟢，一眼看出哪一區還沒過。
     總覽的燈可以點，直接捲到那一區。 */
  var LIGHT_NAMES={dialog:'對話',vocab:'單字',phonics:'發音',grammar:'文法',wordgame:'單字遊戲'};
  function ensureLightCss(){
    if(document.getElementById('joy-lights-css')) return;
    var s=document.createElement('style'); s.id='joy-lights-css';
    s.textContent='#joy-lights{position:sticky;top:0;z-index:50;background:rgba(255,253,248,.95);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);padding:10px 4px;display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px dashed #e7e0d2;margin-bottom:10px}'
      +'.joy-light{border:1px solid #e7e0d2;background:#fff;border-radius:999px;padding:8px 12px;font-weight:900;font-size:14px;min-height:40px;cursor:pointer}'
      +'.joy-light.done{background:#e6f7ee;border-color:#9fd8c0}'
      +'.joy-home{text-decoration:none;color:#145a51;background:#fff6e0;border-color:#e8c977;display:inline-flex;align-items:center}'
      +'.joy-light-badge{margin-left:8px;font-size:15px;font-weight:900}'
      +'.joy-light-badge.todo{color:#c0392b}.joy-light-badge.done{color:#145a51}';
    document.head.appendChild(s);
  }
  function renderLights(){
    ensureLightCss();
    var bar=document.getElementById('joy-lights');
    if(!bar){
      bar=document.createElement('div'); bar.id='joy-lights';
      var wrap=document.querySelector('.wrap')||document.body;
      wrap.insertBefore(bar,wrap.firstChild);
    }
    bar.innerHTML='';
    // 2026-12-05：加入主畫面當 App 用時沒有返回鍵，固定在頂端放「回主選單」
    var home=document.createElement('a'); home.href='./index.html'; home.className='joy-light joy-home'; home.textContent='🏠 主選單';
    bar.appendChild(home);
    Object.keys(LIGHT_NAMES).forEach(function(k){
      var done=!!completed[k];
      var b=document.createElement('button'); b.type='button';
      b.className='joy-light'+(done?' done':'');
      b.textContent=(done?'🟢 ':'🔴 ')+LIGHT_NAMES[k];
      b.onclick=function(){
        var el=document.getElementById('joy-heading-panel-'+k)||document.getElementById('panel-'+k);
        if(el&&el.scrollIntoView) el.scrollIntoView({behavior:'smooth',block:'start'});
      };
      bar.appendChild(b);
    });
    Object.keys(LIGHT_NAMES).forEach(function(k){
      var h=document.getElementById('joy-heading-panel-'+k); if(!h) return;
      var badge=h.querySelector('.joy-light-badge');
      if(!badge){ badge=document.createElement('span'); badge.className='joy-light-badge'; h.appendChild(badge); }
      badge.textContent=completed[k]?'🟢 完成':'🔴 未完成';
      badge.className='joy-light-badge '+(completed[k]?'done':'todo');
    });
  }
  /* 口說過關門檻（Emma 2026-09-03，比照小鑽石）：每句/每字要拿滿 5 顆星，
     或念滿 5 遍（只算真的有收到聲音、進到評分的那幾遍）。取代原本的「我已練習完這一區」自我申報按鈕。 */
  /* 2026-12-04 修：①念的遍數存 localStorage（以前重新整理就歸零）②同一句話出現好幾次（如 I don't know. ×5）
     共用進度，念過關一次全部過 ③有錄到聲音但辨識不出字（Hahaha、Yummy! 這類）也算一遍 ④每句顯示「已念 n/5 遍」。 */
  var PASS_KEY='joy-pass-'+location.pathname;
  var joyBest={dialog:{},vocab:{}},joyAtt={dialog:{},vocab:{}},lastRec=null;   // 以「正規化後的文字」為 key
  // 只保存「這一輪」（Emma 12/4：當天第二輪不能靠第一輪的次數直接過）：
  // 30 分鐘內重新整理（含 iOS 切 App 後 Safari 自動重載）保留進度；超過 30 分鐘沒念＝新的一輪；五區全完成就清掉。
  var ROUND_MS=30*60*1000;
  try{ var saved=JSON.parse(localStorage.getItem(PASS_KEY)||'null'); if(saved&&saved.at&&(Date.now()-saved.at)<ROUND_MS&&saved.best&&saved.att){ joyBest=saved.best; joyAtt=saved.att; } else localStorage.removeItem(PASS_KEY); }catch(_){}
  function savePass(){ try{ localStorage.setItem(PASS_KEY, JSON.stringify({at:Date.now(),best:joyBest,att:joyAtt})); }catch(_){} }
  function clearPass(){ try{ localStorage.removeItem(PASS_KEY); }catch(_){} }
  function itemPassed(best,att){ return best===5||att>=5; }
  function speechList(key){ return key==='dialog'?(window.dialogueLines||[]):(window.vocab||[]); }
  function speechText(key,item){ return key==='dialog'?item.text:item.word; }
  function passKey(key,i){ var it=speechList(key)[i]; return it ? String(speechText(key,it)).toLowerCase().replace(/[^a-z0-9']+/g,' ').trim() : ''; }
  function isScorable(key,i){ var it=speechList(key)[i]; return !!(it && it.scored!==false && document.getElementById((key==='dialog'?'d':'v')+i+'-start')); }
  function remainCount(key){
    var list=speechList(key),n=0;
    for(var i=0;i<list.length;i++){
      // 純聽的句子（scored:false，如 Hahaha…、Meow!）畫面上沒有錄音鍵，不能算進過關門檻，否則永遠過不了。
      if(!isScorable(key,i)) continue;
      var k=passKey(key,i);
      if(!itemPassed(joyBest[key][k]||0,joyAtt[key][k]||0)) n++;
    }
    return n;
  }
  function showItemProgress(key){
    var list=speechList(key), pre=key==='dialog'?'d':'v';
    for(var i=0;i<list.length;i++){
      if(!isScorable(key,i)) continue;
      var stars=document.getElementById(pre+i+'-stars'); if(!stars) continue;
      var el=document.getElementById(pre+i+'-att');
      if(!el){ el=document.createElement('div'); el.id=pre+i+'-att'; el.className='mini-note'; stars.parentNode.insertBefore(el, stars.nextSibling); }
      var k=passKey(key,i), b=joyBest[key][k]||0, a=joyAtt[key][k]||0;
      el.textContent = itemPassed(b,a) ? '✅ 這句過關了' : '已念 '+Math.min(a,5)+' / 5 遍'+(b?'（最好 '+b+' 顆星）':'');
    }
  }
  function countAttempt(key,idx,stars){
    var k=passKey(key,idx); if(!k) return;
    joyAtt[key][k]=(joyAtt[key][k]||0)+1;
    joyBest[key][k]=Math.max(joyBest[key][k]||0,stars||0);
    savePass(); refreshStatus(key);
  }
  // 錄到聲音但辨識不出字：也算一遍（sttRec 會呼叫）
  window.__joyHeardNoText=function(){ if(lastRec) countAttempt(lastRec.key,lastRec.idx,0); };
  function addAutoStatus(key,panelId){
    var panel=document.getElementById(panelId);
    if(!panel || document.getElementById('joy-status-'+key)) return;
    var d=document.createElement('div'); d.className='joy-flow-note'; d.id='joy-status-'+key;
    panel.appendChild(d); refreshStatus(key);
  }
  function refreshStatus(key){
    var d=document.getElementById('joy-status-'+key); if(!d) return;
    var n=remainCount(key);
    showItemProgress(key);
    if(n===0){ d.textContent='✅ 這一區達標，自動過關！'; if(!completed[key]) markComplete(key); }
    else d.textContent='還有 '+n+' 個沒達標（每個要拿 5 顆星，或念滿 5 遍）。';
  }
  function trackSpeechScores(){
    if(typeof window.scoreSpeech!=='function' || window.scoreSpeech.__joyThreshold) return;
    var old=window.scoreSpeech;
    window.scoreSpeech=function(expected,heard){
      var r=old(expected,heard);
      var key=null,idx=-1;
      if(lastRec && speechList(lastRec.key)[lastRec.idx] && speechText(lastRec.key,speechList(lastRec.key)[lastRec.idx])===expected){
        key=lastRec.key; idx=lastRec.idx;
      }else{
        ['dialog','vocab'].some(function(k){
          var list=speechList(k);
          for(var i=0;i<list.length;i++){ if(speechText(k,list[i])===expected){ key=k; idx=i; return true; } }
          return false;
        });
      }
      if(key!==null) countAttempt(key,idx,(r&&r.stars)||0);
      return r;
    };
    window.scoreSpeech.__joyThreshold=true;
  }  function reportText(){
    var sections=Object.keys(completed).filter(function(k){return completed[k];}).length;
    var dialogStars=(window.scores||[]).reduce(function(a,n){return a+(n||0);},0);
    var vocabStars=(window.vScores||[]).reduce(function(a,n){return a+(n||0);},0);
    return unitLabel()+' 複習完成，請家長確認。\n'
      +'已完成 '+sections+' / 5 區：對話、單字、發音、文法、單字遊戲。\n'
      +'口說嘗試：對話 '+speechAttempts.dialog+' 次、單字 '+speechAttempts.vocab+' 次。\n'
      +'星星紀錄：對話 '+dialogStars+' 顆、單字 '+vocabStars+' 顆。\n'
      +'孩子已主動按下「請家長確認」。';
  }
  function sendTelegram(button,status){
    if(!JOY_NOTIFY_ENDPOINT){ status.textContent='通知服務準備中，請家長稍後確認。'; return; }
    button.disabled=true; status.textContent='通知傳送中…';
    fetch(JOY_NOTIFY_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:reportText()})})
      .then(function(r){ if(!r.ok) throw new Error('send failed'); return r.json(); })
      .then(function(){ status.textContent='已傳送給家長。'; button.textContent='已傳送完成通知'; })
      .catch(function(){ status.textContent='暫時無法傳送，請再按一次。'; button.disabled=false; });
  }
  function renderParentCard(){
    var old=document.getElementById('joy-parent-card');
    var done=Object.keys(completed).filter(function(k){return completed[k];}).length;
    if(done<5){ if(old) old.remove(); return; }
    clearPass();   // 這一輪完成：清掉口說紀錄，下一輪一定從零開始
    if(old) return;
    var card=document.createElement('section');
    card.id='joy-parent-card'; card.className='joy-parent-card';
    card.innerHTML='<div class="big">全部完成！</div><div class="zh">五區都達標了，按下按鈕請家長確認。</div><button class="next" type="button" id="joy-send-report">請家長確認，傳送完成通知</button><div class="joy-report-status" id="joy-report-status"></div><a class="next" href="./index.html" style="display:inline-block;margin-top:12px;text-decoration:none;background:#fff;color:#145a51;border:2px solid #207f71;border-radius:12px;padding:12px 18px;font-weight:900">🏠 回主選單，選下一課</a>';
    document.querySelector('.wrap').appendChild(card);
    document.getElementById('joy-send-report').onclick=function(){ sendTelegram(this,document.getElementById('joy-report-status')); };
  }
  function wrapSpeechAttempts(){
    if(typeof window.recLine==='function' && !window.recLine.__joyTracked){
      var oldLine=window.recLine;
      window.recLine=function(i){ stopPlayAll(); speechAttempts.dialog++; lastRec={key:'dialog',idx:i}; return oldLine(i); };
      window.recLine.__joyTracked=true;
    }
    if(typeof window.recVocab==='function' && !window.recVocab.__joyTracked){
      var oldVocab=window.recVocab;
      window.recVocab=function(i){ stopPlayAll(); speechAttempts.vocab++; lastRec={key:'vocab',idx:i}; return oldVocab(i); };
      window.recVocab.__joyTracked=true;
    }
  }
  /* ===== 從預習頁搬過來的內容（2026-09-03）：整段連播、文法聽跟念、字母單音 ===== */
  /* Azure 真人聲只給「聽整段對話」這種純聽功能用；跟讀卡片旁邊就是麥克風，示範一律 speechSynthesis。
     開始收音前必須 azStop()，否則 iPad 上音訊通道會打架。載入失敗自動退回 window.speak。 */
  var TTS_BASE='https://apple-bedtime-story.onrender.com';
  var AZ_VOICE={nick:'en-US-GuyNeural',abby:'en-US-JennyNeural',fifi:'en-US-AnaNeural',sam:'en-US-GuyNeural',ann:'en-US-JennyNeural',together:'en-US-AriaNeural',
    bobo:'en-US-BrandonNeural',lady:'en-US-NancyNeural',girl:'en-US-AnaNeural'}; // 第 2 冊角色
  var azCache={},azActive=null;
  function azStop(){ if(azActive){ azActive.onended=null; try{azActive.pause();}catch(e){} azActive=null; } }
  function azWarm(){ try{ fetch(TTS_BASE+'/api/tts/status',{cache:'no-store'}).catch(function(){}); }catch(e){} }
  function azSpeak(text,role,onEnd){
    var voice=AZ_VOICE[role]||AZ_VOICE.together,key=voice+'|'+text;
    function run(url){
      var a=new Audio(url); azActive=a;
      a.onended=function(){ if(azActive===a)azActive=null; if(onEnd)onEnd(); };
      a.play().catch(function(){ if(azActive===a)azActive=null; window.speak(text,role,onEnd); });
    }
    if(azCache[key]){ run(azCache[key]); return; }
    fetch(TTS_BASE+'/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text,voice:voice})})
      .then(function(r){ if(!r.ok) throw new Error('tts'); return r.blob(); })
      .then(function(b){ var u=URL.createObjectURL(b); azCache[key]=u; run(u); })
      .catch(function(){ window.speak(text,role,onEnd); });
  }
  /* ===== 卡片「🔊 聽」改 Azure 真人聲（2026-12-04）=====
     收音已改走 Azure 錄音辨識，不再怕 HTML5 Audio 毒害 webkitSpeechRecognition。
     iOS 要求在點擊當下播放：①開頁就預抓本頁所有句子/單字的音檔 ②共用一個在點擊中啟用過的 <audio>
     ③抓不到或播不了就退回原本的 speechSynthesis。錄音中不播（isRecording）。 */
  var SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  var cardEl=null, cardSeq=0;
  function cardAudio(){ if(!cardEl){ cardEl=new Audio(); cardEl.preload='auto'; } return cardEl; }
  function azFetch(text,role){
    var voice=AZ_VOICE[role]||AZ_VOICE.together, key=voice+'|'+text;
    if(azCache[key]) return Promise.resolve(azCache[key]);
    return fetch(TTS_BASE+'/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text,voice:voice})})
      .then(function(r){ if(!r.ok) throw new Error('tts'); return r.blob(); })
      .then(function(b){ var u=URL.createObjectURL(b); azCache[key]=u; return u; });
  }
  function cardSpeak(text,role){
    if(isRecording) return;
    azStop(); try{ window.speechSynthesis.cancel(); }catch(_){}
    var el=cardAudio(), seq=++cardSeq;
    var voice=AZ_VOICE[role]||AZ_VOICE.together, cached=azCache[voice+'|'+text];
    function fallback(){ if(seq===cardSeq) window.speak(text,role); }
    function play(u){ if(seq!==cardSeq) return; el.src=u; var p=el.play(); if(p&&p.catch) p.catch(fallback); }
    if(cached){ play(cached); return; }
    try{ el.src=SILENT; var p0=el.play(); if(p0&&p0.catch) p0.catch(function(){}); }catch(_){}   // 先在點擊當下啟用播放器
    var timer=setTimeout(function(){ seq===cardSeq && (cardSeq++, window.speak(text,role)); }, 4000); // Render 剛睡醒太久就先用機械音
    azFetch(text,role).then(function(u){ clearTimeout(timer); play(u); }).catch(function(){ clearTimeout(timer); fallback(); });
  }
  function cardItems(){
    var out=[];
    (window.dialogueLines||[]).forEach(function(l){ out.push({text:l.text, role:l.role}); });
    (window.vocab||[]).forEach(function(w){ out.push({text:w.say||w.word, role:'together'}); });
    return out;
  }
  function prefetchCards(){
    var items=cardItems(), i=0;
    function next(){ if(i>=items.length) return; var it=items[i++]; azFetch(it.text,it.role).catch(function(){}).then(next); }
    next(); next(); next();   // 3 條並行
  }
  function wireAzureCards(){
    [['panel-dialog',function(i){ var l=(window.dialogueLines||[])[i]; return l&&{text:l.text,role:l.role}; }],
     ['panel-vocab',function(i){ var w=(window.vocab||[])[i]; return w&&{text:w.say||w.word,role:'together'}; }]].forEach(function(cfg){
      var panel=document.getElementById(cfg[0]); if(!panel || panel.__joyAz) return; panel.__joyAz=true;
      // 在 panel 的捕獲階段攔下卡片上的「🔊 聽」，不讓按鈕原本的 inline onclick（機械音）執行
      panel.addEventListener('click',function(e){
        var btn=e.target.closest && e.target.closest('button.listen'); if(!btn || !panel.contains(btn)) return;
        var card=btn.closest('.card'); if(!card) return;
        var idx=[].indexOf.call(panel.querySelectorAll('.card'),card), it=cfg[1](idx); if(!it) return;
        e.stopPropagation(); e.preventDefault();
        if(!btn.disabled) cardSpeak(it.text,it.role);
      },true);
    });
    prefetchCards();
  }
  var playAllStop=false,stopPlayAll=function(){};
  function addPlayAll(){
    var panel=document.getElementById('panel-dialog');
    if(!panel || document.getElementById('joy-playall') || typeof window.speak!=='function') return;
    var bar=document.createElement('div'); bar.className='joy-section-finish';
    bar.innerHTML='<button class="next" type="button" id="joy-playall">▶️ 聽整段對話</button> <button class="next" type="button" id="joy-playall-stop" style="display:none">⏹ 停止</button>';
    panel.insertBefore(bar,panel.firstChild);
    var btn=document.getElementById('joy-playall'),stop=document.getElementById('joy-playall-stop');
    function done(){ playAllStop=true; btn.style.display=''; stop.style.display='none'; }
    stopPlayAll=function(){ done(); azStop(); try{window.speechSynthesis.cancel();}catch(e){} };
    function playFrom(i){
      var dl=window.dialogueLines||[];
      if(playAllStop || i>=dl.length){ done(); return; }
      var startBtn=document.getElementById('d'+i+'-start');
      var card=startBtn&&startBtn.closest?startBtn.closest('.card'):null;
      if(card&&card.scrollIntoView) card.scrollIntoView({behavior:'smooth',block:'center'});
      azSpeak(dl[i].text, dl[i].role, function(){ setTimeout(function(){ if(!playAllStop) playFrom(i+1); },450); });
    }
    btn.onclick=function(){ playAllStop=false; btn.style.display='none'; stop.style.display=''; playFrom(0); };
    stop.onclick=function(){ stopPlayAll(); };
    azWarm();
  }
  function addGrammarListen(){
    var panel=document.getElementById('panel-grammar');
    var g=window.grammar;
    if(!panel || !g || !g.quiz || document.getElementById('joy-gram-listen') || typeof window.speak!=='function') return;
    var box=document.createElement('div'); box.id='joy-gram-listen'; box.className='card';
    var html='<div class="zh">先聽、跟著念一遍，再做下面的測驗。</div>';
    g.quiz.forEach(function(q,i){
      html+='<div class="row" style="margin-top:8px"><button class="act listen" onclick="speak('+JSON.stringify(q.full).replace(/"/g,'&quot;')+',\'together\')">🔊 '+q.full+'</button><span class="zh">'+(q.zh||'')+'</span></div>';
    });
    box.innerHTML=html;
    var test=document.getElementById('grammar-test');
    if(test) panel.insertBefore(box,test); else panel.appendChild(box);
  }
  function addLetterSounds(){
    var panel=document.getElementById('panel-phonics');
    var ph=window.phonics;
    if(!panel || !ph || !ph.length || panel.querySelector('.joy-letter-sound') || typeof window.speak!=='function') return;
    var rows=panel.querySelectorAll('.card .row');
    ph.forEach(function(p,i){
      var row=rows[i]; if(!row || !p.phon) return;
      row.insertAdjacentHTML('afterbegin','<button class="act listen joy-letter-sound" onclick="speak('+JSON.stringify(p.phon).replace(/"/g,'&quot;')+',\'together\')">🔡 '+p.letter+' 的音 '+(p.sound||'')+'</button>');
    });
  }
  /* 選聲升級（2026-09-03）：兩輪選聲——第一輪只挑「偏好名單中有增強/Siri 版」的名字，
     沒有才照原順序退回。家長下載任何名單內的增強音（如 Allison/Tom 增強）就會自動被用到，
     不會被名單更前面的內建普通音（Samantha/Aaron compact）擋住。 */
  function upgradePickVoice(){
    if(typeof window.pickVoice!=='function' || window.pickVoice.__joyEnh) return;
    var ENH=/enhanced|premium|siri/i;
    window.pickVoice=function(role){
      var vs=(window.speechSynthesis&&speechSynthesis.getVoices&&speechSynthesis.getVoices())||[];
      var en=vs.filter(function(v){return /en[-_](US|GB|AU)/i.test(v.lang);});
      if(!en.length) return null;
      var bad=window.BAD_VOICE||/Fred|Albert|Zarvox/i;
      var good=en.filter(function(v){return !bad.test(v.name);}); if(!good.length) good=en;
      function isEnh(v){return ENH.test(v.name+'|'+(v.voiceURI||''));}
      var pref=(role==='nick'||role==='bobo')?['Tom','Nathan','Aaron','Arthur','Daniel','Alex']
        :(role==='fifi'||role==='girl')?['Joelle','Karen','Tessa','Moira','Samantha','Allison']
        :['Allison','Samantha','Ava','Joelle','Karen'];
      for(var pass=0;pass<2;pass++){
        for(var i=0;i<pref.length;i++){
          var hits=good.filter(function(v){return v.name.indexOf(pref[i])>=0;});
          if(pass===0) hits=hits.filter(isEnh);
          if(hits.length) return hits.find(isEnh)||hits[0];
        }
      }
      return good.find(isEnh)||good[0];
    };
    window.pickVoice.__joyEnh=true;
  }
  function enableSinglePageFlow(){
    upgradePickVoice();
    var tabs=document.querySelector('.tabs'); if(tabs) tabs.remove();
    addHeading('panel-dialog','對話','先聽、再開口念；每句要拿 5 顆星，或念滿 5 遍才過關。');
    addHeading('panel-vocab','單字','每個單字要拿 5 顆星，或念滿 5 遍才過關。');
    addHeading('panel-phonics','發音','完成聽音挑戰。');
    addHeading('panel-grammar','文法','完成文法挑戰。');
    addHeading('panel-wordgame','單字遊戲','完成聽字挑戰。');
    addAutoStatus('dialog','panel-dialog');
    addAutoStatus('vocab','panel-vocab');
    wireAzureCards();
    // addPlayAll();  // 2026-12-04 Emma：「▶️ 聽整段對話」故障且孩子幾乎沒用，先取消（函式保留，要恢復就打開這行）
    addGrammarListen();
    addLetterSounds();
    renderLights();
    wrapSpeechAttempts();
    trackSpeechScores();
    if(window.CH && CH.phonics) CH.phonics.start();
    if(window.CH && CH.grammar) CH.grammar.start();
    if(typeof window.wgStart==='function') window.wgStart();
  }
  function trackChallengeCompletion(){
    if(!window.Challenge || window.Challenge.prototype.congrats.__joyTracked) return;
    var oldCongrats=window.Challenge.prototype.congrats;
    window.Challenge.prototype.congrats=function(){
      oldCongrats.call(this);
      if(completed.hasOwnProperty(this.key)) markComplete(this.key);
    };
    window.Challenge.prototype.congrats.__joyTracked=true;
  }

  ready(function(){
    injectStyle();
    removeTalkGame();
    if(window.CH && typeof window.Challenge==='function'){
      if(typeof window.phExamples==='function') new window.Challenge('phonics','phonics-test', function(){
        var examples=window.phExamples();
        return window.shuffle(examples).slice(0,Math.min(6,examples.length)).map(function(x){ return window.qPhonics(x); });
      });
      if(window.grammar && window.grammar.quiz) new window.Challenge('grammar','grammar-test', function(){ return window.grammar.quiz.map(function(_,i){ return window.qGrammar(i); }); });
    }
    try{ if(typeof window.buildDialog==='function') window.buildDialog(); }catch(_){ }
    try{ if(typeof window.buildVocab==='function') window.buildVocab(); }catch(_){ }
    try{ if(typeof window.buildPhonics==='function') window.buildPhonics(); }catch(_){ }
    try{ if(typeof window.buildGrammar==='function') window.buildGrammar(); }catch(_){ }
    try{ if(typeof window.updateProgress==='function') window.updateProgress(); }catch(_){ }
    trackChallengeCompletion();
    enableSinglePageFlow();
  });
})();
