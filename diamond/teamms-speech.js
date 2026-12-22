/* 貝兒美語共用語音檔（2026-12-22，比照 Joy v24 的做法）：真人示範音＋錄音辨識＋評分。
   所有課（含手寫的第一冊 Lesson 1）都載入這一份，在頁面自己的 <script> 之前。改這裡＝全部課生效；
   改完要 bump 產生器的 VERSION（見 skill）。
   - 示範音：Azure 真人聲（/api/tts），抓不到或 4 秒沒回就退回瀏覽器語音。
   - 收音：自己錄音 → 16kHz mono WAV → /api/stt。不用 webkitSpeechRecognition（iOS 同一頁只有第一次收得到音）。 */
var SPEECH_BASE='https://apple-bedtime-story.onrender.com';
var AZ_VOICE={sam:'en-US-GuyNeural',ann:'en-US-JennyNeural',together:'en-US-AriaNeural',
  man:'en-US-BrandonNeural',lady:'en-US-NancyNeural',girl:'en-US-AnaNeural'};

/* ===== 評分 ===== */
var CONTRACTIONS={"i'm":'i am',im:'i am',"what's":'what is',whats:'what is',"don't":'do not',dont:'do not',"let's":'let us',lets:'let us',
  "it's":'it is',"he's":'he is',"she's":'she is',"that's":'that is',"there's":'there is',"where's":'where is',"who's":'who is',"how's":'how is',
  "they're":'they are',"we're":'we are',"you're":'you are',"isn't":'is not',"aren't":'are not',"doesn't":'does not',"can't":'can not',cannot:'can not'};
var HOMO={to:'two',too:'two',two:'two',for:'four',fore:'four',four:'four',ate:'eight',eight:'eight',won:'one',one:'one',our:'our',hour:'our',no:'no',know:'no',new:'new',knew:'new',there:'there',their:'there',theyre:'there',here:'here',hear:'here',your:'your',youre:'your',by:'by',buy:'by',bye:'by',see:'see',sea:'see',be:'be',bee:'be',right:'right',write:'right',son:'son',sun:'son',meat:'meat',meet:'meat',week:'week',weak:'week',wait:'wait',weight:'wait',pair:'pair',pear:'pair',plane:'plane',plain:'plain',road:'road',rode:'road',sale:'sale',sail:'sale',tail:'tail',tale:'tale',threw:'threw',through:'threw',wood:'wood',would:'wood',flour:'flour',flower:'flour',blue:'blue',blew:'blue',night:'night',knight:'night',hi:'hi',high:'hi',mail:'mail',male:'mail',eye:'i',i:'i',red:'red',read:'red',grey:'gray',ok:'okay'};
var CN1={zero:0,oh:0,o:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9};
var CN2={ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
var CN3={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
/* 同音字＋數字收斂。連續個位數只在 3 位以上才合併，否則 "two to" 會被誤併成 22。 */
function canonSeq(str){
  var words=String(str||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim().split(' ').filter(Boolean);
  words=words.map(function(w){return HOMO.hasOwnProperty(w)?HOMO[w]:w;});
  var out=[],i=0;
  while(i<words.length){
    var w=words[i],v=null;
    if(/^\d+$/.test(w)){out.push(w);i++;continue;}
    if(CN3[w]!==undefined){v=CN3[w];if(CN1[words[i+1]]>0){v+=CN1[words[i+1]];i++;}}
    else if(CN2[w]!==undefined)v=CN2[w];
    else if(CN1[w]!==undefined)v=CN1[w];
    if(v===null){out.push(w);i++;continue;}
    while(words[i+1]==='hundred'||words[i+1]==='thousand'){
      v=v*(words[i+1]==='hundred'?100:1000);i++;
      if(words[i+1]==='and')i++;
      var nx=words[i+1],add=null;
      if(nx!==undefined){
        if(CN3[nx]!==undefined){add=CN3[nx];if(CN1[words[i+2]]>0){add+=CN1[words[i+2]];i++;}}
        else if(CN2[nx]!==undefined)add=CN2[nx];
        else if(CN1[nx]>0)add=CN1[nx];
        if(add!==null){v+=add;i++;}
      }
    }
    out.push(String(v));i++;
  }
  var m=[],run=[];
  function flush(){ if(run.length>=3) m.push(run.join('')); else m=m.concat(run); run=[]; }
  out.forEach(function(t){ if(/^\d$/.test(t)) run.push(t); else { flush(); m.push(t); } });
  flush();
  return m;
}
function normalizeSpeech(v){
  var s=String(v||'').toLowerCase().replace(/[‘’]/g,"'").replace(/[a-z']+/g,function(w){ return CONTRACTIONS.hasOwnProperty(w)?CONTRACTIONS[w]:w; });
  return canonSeq(s).join(' ');
}
function soundCode(word){
  var s=String(word||'').toUpperCase().replace(/[^A-Z]/g,''); if(!s) return '';
  var map={B:'1',F:'1',P:'1',V:'1',C:'2',G:'2',J:'2',K:'2',Q:'2',S:'2',X:'2',Z:'2',D:'3',T:'3',L:'4',M:'5',N:'5',R:'6'};
  var out=s.charAt(0),last=map[out]||'';
  for(var i=1;i<s.length&&out.length<4;i++){ var c=map[s.charAt(i)]||''; if(c&&c!==last) out+=c; last=c; }
  return (out+'000').slice(0,4);
}
function editDistance(a,b){
  var row=[],i,j; for(i=0;i<=b.length;i++) row[i]=i;
  for(i=1;i<=a.length;i++){ var prev=row[0]; row[0]=i;
    for(j=1;j<=b.length;j++){ var old=row[j]; row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a.charAt(i-1)===b.charAt(j-1)?0:1)); prev=old; } }
  return row[b.length];
}
/* 只念一個字時辨識器常選近音字（wig→week），算對。數字一定要完全一樣（thirteen／thirty 不能互通）。 */
function isNearSingleWord(e,h){
  if(/\d/.test(e+h)) return e===h;
  if(soundCode(e)!==soundCode(h)) return false;
  var d=editDistance(e,h);
  return d<=Math.max(2,Math.floor(Math.max(e.length,h.length)/2)) || (/g$/.test(e)&&/k$/.test(h)&&d<=3);
}
/* 同一個數字連念兩次以上，辨識會黏成 22、22 22、1010，要算對；只有 11 不算（分不出 one one 和 eleven）。 */
function isRepeatedNumber(e,h){ return /^\d+$/.test(e) && h!=='' && h!=='11' && h.split(e).join('')===''; }
function scoreSpeech(expected,heard){
  var e=normalizeSpeech(expected).split(' ').filter(Boolean),h=normalizeSpeech(heard).split(' ').filter(Boolean);
  if(!h.length) return {stars:0};
  if(e.length===1&&h.length===1&&isNearSingleWord(e[0],h[0])) return {stars:5};
  if(e.length===1&&isRepeatedNumber(e[0],h.join(''))) return {stars:5};
  var cur=0,matched=0;
  for(var i=0;i<e.length;i++){ var at=h.indexOf(e[i],cur); if(at!==-1){ matched++; cur=at+1; } }
  var pct=Math.max(0,Math.min(1,matched/Math.max(e.length,1)-Math.max(h.length-e.length-2,0)*0.04));
  var stars=Math.ceil(pct*5+0.25);
  if(matched===e.length) stars=5;
  if(matched===0) stars=1;
  return {stars:Math.max(1,Math.min(5,stars))};
}

/* ===== 瀏覽器語音（備援） ===== */
var BAD_VOICE=/Fred|Albert|Zarvox|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed|Rishi/i;
function pickVoice(role){
  var vs=(window.speechSynthesis&&speechSynthesis.getVoices&&speechSynthesis.getVoices())||[];
  var en=vs.filter(function(v){return /en[-_](US|GB|AU)/i.test(v.lang);}); if(!en.length) return null;
  var good=en.filter(function(v){return !BAD_VOICE.test(v.name);}); if(!good.length) good=en;
  function isEnh(v){ return /enhanced|premium|siri/i.test(v.name+'|'+(v.voiceURI||'')); }
  var pref=(role==='sam'||role==='man')?['Tom','Nathan','Aaron','Arthur','Daniel','Alex']:['Allison','Joelle','Samantha','Ava','Karen'];
  for(var pass=0;pass<2;pass++) for(var i=0;i<pref.length;i++){
    var hits=good.filter(function(v){return v.name.indexOf(pref[i])>=0&&(pass===1||isEnh(v));});
    if(hits.length) return hits.find(isEnh)||hits[0];
  }
  return good.find(isEnh)||good[0];
}
function browserSpeak(text,setup,done){
  try{
    window.speechSynthesis.cancel();
    var u=new SpeechSynthesisUtterance(text); u.volume=1; setup(u); u.onend=done; u.onerror=done;
    window.speechSynthesis.speak(u);
    setTimeout(function(){ try{ window.speechSynthesis.resume(); }catch(_){} },90);
  }catch(e){ done(); }
}

/* ===== 真人示範音 =====
   iOS 只准在點擊當下播放：整頁共用一個 <audio>，第一次點擊時先播靜音啟用，之後換 src 就能播。 */
var SILENT='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
var speakSeq=0,primed=false,isRecording=false,ttsUrls={},ttsPending={},playerEl=null;
function player(){ if(!playerEl){ playerEl=new Audio(); playerEl.preload='auto'; } return playerEl; }
function warmSpeech(){ try{ fetch(SPEECH_BASE+'/api/tts/status',{cache:'no-store'}).catch(function(){}); }catch(e){} }
function ttsFetch(text,role){
  var voice=AZ_VOICE[role]||AZ_VOICE.together,key=voice+'|'+text;
  if(ttsUrls[key]) return Promise.resolve(ttsUrls[key]);
  if(!ttsPending[key]) ttsPending[key]=fetch(SPEECH_BASE+'/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text,voice:voice})})
    .then(function(r){ if(!r.ok) throw new Error('tts '+r.status); return r.blob(); })
    .then(function(b){ delete ttsPending[key]; return ttsUrls[key]=URL.createObjectURL(b); })
    .catch(function(e){ delete ttsPending[key]; throw e; });
  return ttsPending[key];
}
function stopSpeech(){
  speakSeq++;
  if(playerEl){ playerEl.onended=playerEl.onerror=null; try{ playerEl.pause(); }catch(_){} }
  try{ window.speechSynthesis.cancel(); }catch(_){}
}
function primeVoice(){
  if(primed) return; primed=true;
  try{ var p=player(); if(!p.src){ p.src=SILENT; var r=p.play(); if(r&&r.catch) r.catch(function(){}); } }catch(_){}
  try{ var u=new SpeechSynthesisUtterance(' '); u.volume=0; window.speechSynthesis.speak(u); }catch(_){}
}
function speak(text,role,onEnd){
  if(isRecording) return;            // 錄音中不出聲，免得錄進去
  primed=true; stopSpeech();
  var seq=speakSeq,settled=false,finished=false,el=player();
  function finish(){ if(finished||seq!==speakSeq) return; finished=true; if(onEnd) onEnd(); }
  function fallback(){
    if(settled||seq!==speakSeq) return; settled=true; el.onended=el.onerror=null; try{ el.pause(); }catch(_){}
    browserSpeak(text,function(u){ u.lang='en-US'; u.rate=.68; u.pitch=(role==='sam'||role==='man')?.85:1.08; var v=pickVoice(role); if(v) u.voice=v; },finish);
  }
  function play(url){
    if(settled||seq!==speakSeq) return; clearTimeout(timer);
    el.onended=function(){ settled=true; finish(); }; el.onerror=fallback; el.src=url;
    var p=el.play(); if(p&&p.catch) p.catch(fallback);
  }
  var timer=0,ready=ttsUrls[(AZ_VOICE[role]||AZ_VOICE.together)+'|'+text];
  if(ready){ play(ready); return; }
  try{ el.src=SILENT; var p0=el.play(); if(p0&&p0.catch) p0.catch(function(){}); }catch(_){}
  timer=setTimeout(fallback,4000);   // 伺服器剛睡醒太久就先用瀏覽器語音
  ttsFetch(text,role).then(play,function(){ clearTimeout(timer); fallback(); });
}
function autoSpeak(text,role){ if(primed) speak(text,role); }
/* 中文題目維持瀏覽器中文語音（第一冊 Lesson 1 先英後中） */
function speakZh(text,onEnd){
  if(isRecording) return; primed=true; stopSpeech(); var seq=speakSeq;
  browserSpeak(text,function(u){ u.lang='zh-TW'; u.rate=.92;
    var v=((speechSynthesis.getVoices&&speechSynthesis.getVoices())||[]).find(function(x){ return /zh[-_]?(TW|HK|CN)|cmn/i.test(x.lang||''); }); if(v) u.voice=v;
  },function(){ if(seq===speakSeq&&onEnd) onEnd(); });
}
function speakQA(en,zh){ speak(en,'ann',function(){ var seq=speakSeq; setTimeout(function(){ if(seq===speakSeq) speakZh(zh); },220); }); }
function autoSpeakQA(en,zh){ if(primed) speakQA(en,zh); }
/* 開頁先抓好本頁對話與單字，點下去就能馬上播（3 條並行） */
function prefetchSpeech(items){
  var i=0; function next(){ if(i>=items.length) return; var it=items[i++]; ttsFetch(it.text,it.role).catch(function(){}).then(next); }
  next(); next(); next();
}

/* ===== 收音 ===== cb(辨識文字, 有沒有錄到聲音)；聽到聲音但辨識不出字時文字是空的、第二個參數為 true */
var MAX_REC_MS=15000,curRec=null;
function encodeWav(chunks,inRate){
  var total=0,i,j,off=0; for(i=0;i<chunks.length;i++) total+=chunks[i].length;
  var ratio=inRate/16000,n=Math.floor(total/ratio),flat=new Float32Array(total);
  for(i=0;i<chunks.length;i++){ flat.set(chunks[i],off); off+=chunks[i].length; }
  var buf=new ArrayBuffer(44+n*2),dv=new DataView(buf);
  function str(o,s){ for(var k=0;k<s.length;k++) dv.setUint8(o+k,s.charCodeAt(k)); }
  str(0,'RIFF'); dv.setUint32(4,36+n*2,true); str(8,'WAVE'); str(12,'fmt '); dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true);
  dv.setUint32(24,16000,true); dv.setUint32(28,32000,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true); str(36,'data'); dv.setUint32(40,n*2,true);
  for(i=0;i<n;i++){ var a=Math.floor(i*ratio),b=Math.min(total,Math.max(a+1,Math.floor((i+1)*ratio))),s=0;
    for(j=a;j<b;j++) s+=flat[j]; s=Math.max(-1,Math.min(1,s/(b-a))); dv.setInt16(44+i*2,s<0?s*0x8000:s*0x7fff,true); }
  return new Blob([buf],{type:'audio/wav'});
}
function lockListening(on){ isRecording=on; [].forEach.call(document.querySelectorAll('button.listen'),function(b){ b.disabled=on; }); }
function rec(id,cb){
  var out=document.getElementById(id+'-out'),start=document.getElementById(id+'-start'),stop=document.getElementById(id+'-stop');
  function say(t){ if(out) out.textContent=t; }
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC||!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)){ say('此瀏覽器不能錄音，請用 Safari 或 Chrome 開。'); return; }
  if(curRec) curRec.cancel();        // 上一句沒按「念好了」就換句：上一句作廢
  if(window.stopPlayAll) stopPlayAll();
  stopSpeech(); lockListening(true);
  var s={done:false,stream:null,ctx:null,node:null,chunks:[],peak:0,timer:0}; curRec=s;
  function release(){
    clearTimeout(s.timer);
    if(s.node){ try{ s.node.disconnect(); }catch(_){} s.node.onaudioprocess=null; s.node=null; }
    if(s.stream){ s.stream.getTracks().forEach(function(t){ t.stop(); }); s.stream=null; }
    if(s.ctx){ var c=s.ctx; s.ctx=null; try{ var p=c.close(); if(p&&p.catch) p.catch(function(){}); }catch(_){} }
  }
  function finish(text,msg,voiced){
    if(s.done) return; s.done=true; release();
    if(curRec===s){ curRec=null; lockListening(false); }
    if(start) start.disabled=false; if(stop){ stop.disabled=true; stop.onclick=null; }
    if(msg) say(msg);
    cb(text||'',!!voiced);
  }
  s.cancel=function(){ finish('','（已換下一句）'); };
  function send(){
    if(s.done||s.sent) return; s.sent=true;
    var rate=s.ctx.sampleRate; release();
    if(stop) stop.disabled=true;
    if(!s.chunks.length||s.peak<0.02){ finish('','⏹ 沒收到聲音，靠近一點再按一次「開始念」。'); return; }
    say('⏳ 辨識中…');
    var ctl=window.AbortController?new AbortController():null,to=setTimeout(function(){ if(ctl) ctl.abort(); },60000);
    fetch(SPEECH_BASE+'/api/stt?lang=en-US',{method:'POST',headers:{'Content-Type':'audio/wav'},body:encodeWav(s.chunks,rate),signal:ctl?ctl.signal:undefined})
      .then(function(r){ return r.json().then(function(j){ return {ok:r.ok,j:j}; }); })
      .then(function(res){
        clearTimeout(to);
        if(!res.ok){ finish('','🔴 辨識服務有問題，再按一次「開始念」。'); return; }
        var t=(res.j.text||'').trim();
        if(t) finish(t,'👂 聽到：'+t,true); else finish('','👂 有聽到你念了，但聽不出字。再大聲念一次會更好！',true);
      })
      .catch(function(){ clearTimeout(to); warmSpeech(); finish('','🌙 語音伺服器剛睡醒，等 30 秒再按一次「開始念」。'); });
  }
  if(start) start.disabled=true;
  if(stop){ stop.disabled=true; stop.onclick=send; }
  say('🎙 開麥克風中…');
  try{ s.ctx=new AC(); if(s.ctx.resume) s.ctx.resume(); }catch(e){ finish('','此瀏覽器不能錄音。'); return; }
  navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}}).then(function(stream){
    if(s.done){ stream.getTracks().forEach(function(t){ t.stop(); }); return; }
    s.stream=stream;
    var src=s.ctx.createMediaStreamSource(stream),node=s.node=s.ctx.createScriptProcessor(4096,1,1);
    node.onaudioprocess=function(e){
      if(s.done||s.sent) return;
      var c=new Float32Array(e.inputBuffer.getChannelData(0)); s.chunks.push(c);
      for(var i=0;i<c.length;i++){ var a=c[i]<0?-c[i]:c[i]; if(a>s.peak) s.peak=a; }
    };
    src.connect(node); node.connect(s.ctx.destination);
    if(stop) stop.disabled=false;
    say('🎙 錄音中…請大聲念，念完按「念好了」');
    s.timer=setTimeout(send,MAX_REC_MS);
  }).catch(function(e){
    finish('',(e&&e.name==='NotAllowedError')?'🔴 麥克風沒有開權限：請在網址列或設定裡允許麥克風。':'🔴 開不了麥克風（'+(e&&e.name||'錯誤')+'）。');
  });
}

document.addEventListener('click',primeVoice,true);
warmSpeech(); setInterval(warmSpeech,10*60*1000);   // Render 免費方案會睡，開頁先叫醒
