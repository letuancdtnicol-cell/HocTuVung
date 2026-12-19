"use strict";
fillLang("gameLang");
let game = null, gameTimer = null;
function stopGame(){
 clearTimeout(gameTimer);clearInterval(gameTimer);gameTimer=null;game=null;
 $("gameArea").hidden=true;
}
function gamePool(){return filtered($("gameLang").value,$("gameTopic").value).filter(w=>w.word&&w.meaning)}
function gameStats(){
 $("gameScore").textContent="Đúng "+game.correct+" / "+game.total+" · Lượt "+(game.index+1);
}
function gameRecord(w,correct,save=true){
 w.mastered=correct?1:0;w.learned=w.mastered;
 w.remembered=correct&&game?.mode==="write"?1:0;
 w.study_count=Math.max(0,(w.study_count||0)+(correct?1:-1));if(save)persist();
}
function gameBurst(correct){
 const f=$("gameFeedback");f.textContent=correct?"GO · Nhớ được!":"NO · Thử lại";
 f.className=correct?"gameGo":"gameNo";
 if(correct){
  const burst=el("div",undefined,"burst");burst.setAttribute("aria-hidden","true");
  for(let i=0;i<20;i++){const p=el("i");p.style.setProperty("--angle",i*18+"deg");p.style.setProperty("--color",["#ff4984","#42aaff","#985cff","#00bd77","#ff8a24"][i%5]);burst.append(p)}
  $("gameArea").append(burst);setTimeout(()=>burst.remove(),2000);
 }
}
function nextGame(){
 if(!game)return;
 game.index++;
 if(game.index>=game.total){$("gamePrompt").textContent="Hoàn thành!";$("gameAnswers").replaceChildren();$("gameInputArea").hidden=true;$("gameScore").textContent="Đúng "+game.correct+" / "+game.total;return}
 showGame();
}
function showGame(){
 if(!game)return;
 clearInterval(gameTimer);clearTimeout(gameTimer);
 const w=game.queue[game.index];gameStats();game.locked=false;
 $("gameFeedback").textContent="";$("gameFeedback").className="";
 $("gameAnswers").replaceChildren();$("gameInputArea").hidden=game.mode!=="write";$("replaySimon").hidden=true;
 $("gameStage").className=game.mode==="fall"?"fallStage":"";
 $("gamePrompt").style.transform="";$("gamePrompt").className="flash";
 if(game.mode==="write"){
  const kinds=["meaning","word"];if(w.example)kinds.push("example");
  game.kind=kinds[game.index%kinds.length];
  $("gamePrompt").textContent=game.kind==="meaning"?w.word:game.kind==="word"?w.word:w.word+" · Viết câu ví dụ";
  if(game.kind==="word")$("gamePrompt").textContent=w.meaning+" · Viết từ";
  $("gameInput").value="";return;
 }
 $("gamePrompt").textContent=w.hanzi||w.word;
 const options=shuffle([...new Set(game.pool.filter(x=>normalize(x.meaning)!==normalize(w.meaning)).map(x=>x.meaning))]).slice(0,5);
 for(const answer of shuffle([w.meaning,...options])){
  const b=el("button",answer);b.onclick=()=>answerFall(answer===w.meaning);$("gameAnswers").append(b);
 }
 game.started=Date.now();game.duration=Number($("gameSpeed").value)*1000;
 $("gamePrompt").onclick=()=>{if(game&&!game.locked)speak(w.word,w.language)};
 gameTimer=setInterval(()=>{
  if(!game||game.locked)return;
  const ratio=Math.min(1,(Date.now()-game.started)/game.duration);
  const distance=Math.max(0,$("gameStage").clientHeight-$("gamePrompt").offsetHeight);
  $("gamePrompt").style.transform="translateY("+Math.round(ratio*distance)+"px)";
  if(ratio>=1)answerFall(false);
 },250);
}
function answerFall(correct){
 if(!game||game.locked)return;
 game.locked=true;clearInterval(gameTimer);
 if(correct)game.correct++;
 gameRecord(game.queue[game.index],correct);gameBurst(correct);
 $("gamePrompt").onclick=null;$("gamePrompt").style.transform="";
 gameTimer=setTimeout(nextGame,900);
}
function checkWrite(){
 if(!game||game.mode!=="write"||game.locked)return;
 const w=game.queue[game.index],answer=normalize($("gameInput").value);
 if(!answer)return;
 const expected=normalize(game.kind==="meaning"?w.meaning:game.kind==="word"?w.word:w.example);
 const correct=answer===expected;
 game.locked=true;if(correct)game.correct++;gameRecord(w,correct);gameBurst(correct);
 if(!correct)$("gameFeedback").textContent="NO · Đáp án: "+(game.kind==="meaning"?w.meaning:game.kind==="word"?w.word:w.example);
 gameTimer=setTimeout(nextGame,correct?1100:2200);
}
function showSimon(){
 if(!game)return;
 clearTimeout(gameTimer);game.locked=true;game.input=0;
 $("gameInputArea").hidden=true;$("replaySimon").hidden=false;
 $("gamePrompt").textContent="Nhớ chuỗi "+game.sequence.length+" cặp";
 $("gameScore").textContent="Chuỗi "+game.sequence.length+" / "+game.total+" · Đúng "+game.correct;
 $("gameFeedback").textContent="Quan sát từ rồi nghĩa theo thứ tự.";
 const signals=game.sequence.flatMap(i=>[i*2,i*2+1]);let pos=0;
 const signal=()=>{
  if(!game)return;
  if(pos>=signals.length){game.locked=false;$("gameFeedback").textContent="Lượt bạn. Chạm lại đúng thứ tự.";return}
  const b=game.tiles[signals[pos++]];b.classList.add("signal");
  gameTimer=setTimeout(()=>{b.classList.remove("signal");gameTimer=setTimeout(signal,200)},650);
 };signal();
}
function simonClick(i){
 if(!game||game.locked)return;
 const expected=game.sequence.flatMap(n=>[n*2,n*2+1]);
 const pair=Math.floor(i/2),w=game.queue[pair];
 if(i!==expected[game.input]){
  gameRecord(w,false);game.locked=true;gameBurst(false);
  gameTimer=setTimeout(showSimon,1400);return;
 }
 game.input++;game.tiles[i].classList.add("success");
 if(game.input===expected.length){
  game.locked=true;for(const n of game.sequence){gameRecord(game.queue[n],true,false)}persist();
  game.correct=game.sequence.length;gameBurst(true);
  if(game.sequence.length===game.total){$("gamePrompt").textContent="Hoàn thành chuỗi!";$("replaySimon").hidden=true;return}
  game.sequence.push(game.sequence.length);
  gameTimer=setTimeout(()=>{for(const b of $("gameAnswers").children)b.classList.remove("success");showSimon()},1100);
 }
}
function startGame(){
 stopGame();const pool=gamePool(),mode=$("gameMode").value;
 const queue=shuffle(pool).slice(0,mode==="simon"?10:pool.length);
 if(!queue.length){toast("Chưa có từ phù hợp.");return}
 game={pool,queue,mode,index:0,total:queue.length,correct:0,locked:false};
 $("gameArea").hidden=false;$("gamePrompt").onclick=null;
 $("gameStage").className="";
 $("gameAnswers").replaceChildren();
 if(mode==="simon"){
  game.sequence=[0];game.tiles=[];$("gameAnswers").className="simonGrid";
  const tiles=[];
  queue.forEach((w,n)=>{[w.hanzi||w.word,w.meaning].forEach((text,side)=>{const i=n*2+side,b=el("button",text);b.onclick=()=>simonClick(i);game.tiles[i]=b;tiles.push(b)})});
  $("gameAnswers").append(...shuffle(tiles));
  showSimon();
 }else{$("gameAnswers").className="";showGame()}
}
$("startGame").onclick=startGame;$("stopGame").onclick=stopGame;
$("checkGame").onclick=checkWrite;
$("gameInput").onkeydown=e=>{if(e.key==="Enter")checkWrite()};
$("replaySimon").onclick=()=>{if(game?.mode==="simon"){for(const b of $("gameAnswers").children)b.classList.remove("success","signal");clearTimeout(gameTimer);showSimon()}};
