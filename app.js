"use strict";
const $ = id => document.getElementById(id);
const langs = {en:"Tiếng Anh",ja:"Tiếng Nhật","zh-CN":"Tiếng Trung",ko:"Tiếng Hàn",vi:"Tiếng Việt",fr:"Tiếng Pháp",ru:"Tiếng Nga",de:"Tiếng Đức"};
const wordFields = ["id","language","word","meaning","example","example_meaning","created_at","learned","study_count","remembered","mastered","mastery_reading","mastery_script","mastery_production","hanzi","readings","word_type","topic"];
let state = {words:[],readings:[],notes:{},plan:{},nextId:1,nextReadingId:1};
let source = null, SQL, storage, editing = null, readingId = null, studyQueue = [], studyIndex = 0, flipped = false, quizQueue = [], quizIndex = 0, quizCorrect = 0, quizAnswered = false, limit = 60, toastTimer;
const today = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const normalize = s => String(s||"").trim().toLocaleLowerCase().normalize("NFC");
const el = (tag,text,cls) => {const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
function toast(msg){$("toast").textContent=msg;$("toast").style.display="block";clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").style.display="none",3000)}
function openStorage(){return new Promise((resolve,reject)=>{const r=indexedDB.open("hoc-tu-vung-mobile",1);r.onupgradeneeded=()=>r.result.createObjectStore("data");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function storeGet(key){return new Promise((resolve,reject)=>{const r=storage.transaction("data").objectStore("data").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function saveAll(){return new Promise((resolve,reject)=>{const tx=storage.transaction("data","readwrite"), s=tx.objectStore("data");s.put(state,"state");s.put(source,"source");tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error("Không lưu được"))})}
async function persist(){try{await saveAll();updateStatus();return true}catch(e){toast("Không lưu được. Hãy xuất bản sao lưu.");return false}}
function updateStatus(){$("status").textContent=state.words.length+" từ · Lưu trên thiết bị";$("dataInfo").textContent=state.words.length+" từ · "+state.readings.length+" bài đọc"}
function fillLang(id,all=true){const s=$(id);s.replaceChildren();if(all)s.add(new Option("Tất cả","all"));for(const [code,name] of Object.entries(langs))s.add(new Option(name,code))}
function topics(){return [...new Set(state.words.map(w=>w.topic).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"vi"))}
function refreshTopics(){const names=topics();for(const id of ["topicFilter","studyTopic","quizTopic","gameTopic"]){const s=$(id),old=s.value;s.replaceChildren(new Option("Tất cả","all"));names.forEach(t=>s.add(new Option(t,t)));if(names.includes(old))s.value=old} $("topicNames").replaceChildren(...names.map(t=>new Option(t,t)))}
function filtered(lang,topic){return state.words.filter(w=>(lang==="all"||w.language===lang)&&(topic==="all"||w.topic===topic))}
function numbered(){return [...state.words].sort((a,b)=>a.id-b.id)}
function wordNumber(w){return numbered().findIndex(x=>x.id===w.id)+1}
function speak(text,lang){if(!text)return;if(!("speechSynthesis" in window)){toast("Thiết bị không hỗ trợ đọc giọng.");return}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=({en:"en-US",ja:"ja-JP","zh-CN":"zh-CN",ko:"ko-KR",vi:"vi-VN",fr:"fr-FR",ru:"ru-RU",de:"de-DE"})[lang]||lang;u.onerror=()=>{};speechSynthesis.speak(u)}
function navigate(id){if("speechSynthesis" in window)speechSynthesis.cancel();if(id!=="games"&&typeof stopGame==="function")stopGame();document.querySelectorAll(".page").forEach(p=>p.hidden=p.id!==id);document.querySelectorAll("#tabs button").forEach(b=>b.classList.toggle("active",b.dataset.page===id));if(id==="plan")renderPlan();if(id==="reading")renderReadings();if(id==="words")renderWords()}
document.querySelectorAll("#tabs button").forEach(b=>b.onclick=()=>navigate(b.dataset.page));
function renderWords(){
 const q=normalize($("search").value), list=filtered($("langFilter").value,$("topicFilter").value).filter(w=>!q||[w.word,w.hanzi,w.meaning,w.readings].some(x=>normalize(x).includes(q))).sort((a,b)=>b.id-a.id);
 $("wordCount").textContent=list.length+" từ";const box=$("wordList");box.replaceChildren();
 for(const w of list.slice(0,limit)){
  const card=el("article",undefined,"item"), title=el("div",wordNumber(w)+". "+(w.hanzi||w.word),"word");card.append(title);
  if(w.hanzi&&w.word!==w.hanzi)card.append(el("div",w.word,"meta"));
  card.append(el("div",w.meaning),el("div",[langs[w.language]||w.language,w.topic,w.mastered===1?"Đã thuộc":w.mastered===0?"Chưa thuộc":""].filter(Boolean).join(" · "),"meta"));
  const actions=el("div",undefined,"actions"), listen=el("button","🔊 Nghe"), edit=el("button","Sửa");listen.onclick=()=>speak(w.word||w.hanzi,w.language);edit.onclick=()=>openEditor(w);actions.append(listen,edit);card.append(actions);box.append(card);
 }
 $("moreWords").hidden=list.length<=limit;
}
function openEditor(w=null){editing=w?w.id:null;$("editor").hidden=false;$("editorTitle").textContent=w?"Sửa từ":"Thêm từ";$("editLang").value=w?.language||($("langFilter").value==="all"?"en":$("langFilter").value);for(const [id,key] of Object.entries({editWord:"word",editHanzi:"hanzi",editReadings:"readings",editMeaning:"meaning",editExample:"example",editExampleMeaning:"example_meaning",editTopic:"topic"}))$(id).value=w?.[key]||"";$("editType").value=w?.word_type||"Danh từ";$("deleteWord").hidden=!w;$("editor").scrollIntoView({block:"start"});$("editWord").focus()}
function closeEditor(){editing=null;$("editor").hidden=true}
$("addWord").onclick=()=>openEditor();$("cancelEdit").onclick=closeEditor;
$("wordForm").onsubmit=async e=>{e.preventDefault();const fields={language:$("editLang").value,word:$("editWord").value.trim(),hanzi:$("editHanzi").value.trim(),readings:$("editReadings").value.trim(),meaning:$("editMeaning").value.trim(),example:$("editExample").value.trim(),example_meaning:$("editExampleMeaning").value.trim(),word_type:$("editType").value,topic:$("editTopic").value.trim()};
 if(!fields.word||!fields.meaning)return;
 const duplicate=state.words.find(w=>w.id!==editing&&w.language===fields.language&&normalize(w.word)===normalize(fields.word));if(duplicate&&!confirm("Từ này đã có trong danh sách. Vẫn lưu thêm?"))return;
 const existing=state.words.find(w=>w.id===editing);if(existing)Object.assign(existing,fields);else state.words.push({id:state.nextId++,created_at:today(),study_count:0,learned:0,mastered:null,...fields});
 if(await persist()){closeEditor();refreshTopics();renderWords();toast("Đã lưu từ")}};
$("deleteWord").onclick=async()=>{if(editing!==null&&confirm("Xóa từ này?")){state.words=state.words.filter(w=>w.id!==editing);if(await persist()){closeEditor();refreshTopics();renderWords()}}};
for(const id of ["langFilter","topicFilter","search"])$(id).addEventListener(id==="search"?"input":"change",()=>{limit=60;renderWords()});$("moreWords").onclick=()=>{limit+=60;renderWords()};
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function studyPool(lang,topic){return filtered($(lang).value,$(topic).value)}
$("startStudy").onclick=()=>{let pool=studyPool("studyLang","studyTopic"), from=Number($("fromStt").value)||1,to=Number($("toStt").value)||Infinity;const numbers=new Map(numbered().map((w,i)=>[w.id,i+1]));pool=pool.filter(w=>numbers.get(w.id)>=from&&numbers.get(w.id)<=to);const mode=$("studyMode").value;
 if(mode==="spaced")pool=pool.filter(w=>!w.due||w.due<=today());if(mode==="new")pool=pool.filter(w=>!w.study_count);if(mode==="wrong")pool=pool.filter(w=>w.mastered===0);
 studyQueue=shuffle(pool).sort((a,b)=>(a.mastered===0?-1:0)-(b.mastered===0?-1:0));studyIndex=0;if(!studyQueue.length){toast("Không có từ phù hợp.");$("studyArea").hidden=true;return}$("studyArea").hidden=false;showCard()};
function showCard(){flipped=false;const w=studyQueue[studyIndex];if(!w){$("studyProgress").textContent="Đã hoàn thành lượt học."; $("flashCard").textContent="Hoàn thành";$("gradeButtons").hidden=true;$("flipCard").disabled=true;$("studySpeak").disabled=true;return}
 $("flipCard").disabled=false;$("studySpeak").disabled=false;$("studyProgress").textContent=(studyIndex+1)+" / "+studyQueue.length+" · STT "+wordNumber(w);$("flashCard").textContent=w.hanzi||w.word;$("gradeButtons").hidden=true}
function flip(){const w=studyQueue[studyIndex];if(!w)return;flipped=!flipped;$("flashCard").textContent=flipped?[w.meaning,w.example,w.example_meaning].filter(Boolean).join("\n\n"):(w.hanzi||w.word);$("gradeButtons").hidden=!flipped;if(flipped)speak(w.meaning,"vi")}
$("flashCard").onclick=flip;$("flipCard").onclick=flip;$("studySpeak").onclick=()=>{const w=studyQueue[studyIndex];if(w)speak(w.word||w.hanzi,w.language)};
function grade(kind){const w=studyQueue[studyIndex];if(!w)return;w.study_count=(w.study_count||0)+1;w.mastered=kind==="wrong"?0:1;w.remembered=kind==="remember"?1:0;w.learned=w.mastered;const d=new Date();d.setDate(d.getDate()+(kind==="wrong"?1:kind==="remember"?7:3));w.due=[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");studyIndex++;showCard();persist()}
$("gradeWrong").onclick=()=>grade("wrong");$("gradeRight").onclick=()=>grade("right");$("gradeRemember").onclick=()=>grade("remember");
function startQuiz(){quizQueue=shuffle(studyPool("quizLang","quizTopic").filter(w=>w.meaning));quizIndex=0;quizCorrect=0;if(!quizQueue.length){toast("Chưa có từ để chơi.");return}$("quizArea").hidden=false;showQuiz()}
function showQuiz(){quizAnswered=false;$("nextQuiz").hidden=true;$("quizResult").textContent="";$("answers").replaceChildren();const w=quizQueue[quizIndex];if(!w){$("quizQuestion").textContent="Hoàn thành";$("quizScore").textContent=quizCorrect+" / "+quizQueue.length+" đúng";$("quizSpeak").hidden=true;return}
 $("quizSpeak").hidden=false;$("quizScore").textContent=(quizIndex+1)+" / "+quizQueue.length+" · Đúng "+quizCorrect;$("quizQuestion").textContent=w.hanzi||w.word;
 const others=shuffle([...new Set(quizQueue.filter(x=>normalize(x.meaning)!==normalize(w.meaning)).map(x=>x.meaning))]).slice(0,3);
 for(const answer of shuffle([w.meaning,...others])){const b=el("button",answer);b.onclick=()=>{if(quizAnswered)return;quizAnswered=true;const correct=answer===w.meaning;b.className=correct?"success":"danger";$("quizResult").textContent=correct?"Đúng!":"Đáp án: "+w.meaning;if(correct)quizCorrect++;w.mastered=correct?1:0;w.learned=w.mastered;w.study_count=Math.max(0,(w.study_count||0)+(correct?1:-1));persist();$("nextQuiz").hidden=false};$("answers").append(b)}}
$("startQuiz").onclick=startQuiz;$("nextQuiz").onclick=()=>{quizIndex++;showQuiz()};$("quizSpeak").onclick=()=>{const w=quizQueue[quizIndex];if(w)speak(w.word||w.hanzi,w.language)};
function renderReadings(){const box=$("readingList");box.replaceChildren();for(const r of [...state.readings].sort((a,b)=>b.id-a.id)){const b=el("button",(langs[r.language]||r.language)+" · "+r.title);b.style.margin="4px";b.onclick=()=>loadReading(r);box.append(b)}}
function loadReading(r){readingId=r.id;$("readLang").value=r.language;$("readTitle").value=r.title;$("readContent").value=r.content;$("deleteReading").hidden=false;displayReading(r.content,r.language)}
function displayReading(content,lang){const box=$("readingDisplay");box.replaceChildren();const parts=("Segmenter" in Intl)?[...new Intl.Segmenter(lang,{granularity:"word"}).segment(content)].map(x=>x.segment):content.split(/(\s+)/);for(const part of parts){const s=el("span",part);if(part.trim()){s.onclick=()=>{if(String(window.getSelection()).trim())return;speak(part,lang);const w=state.words.find(x=>x.language===lang&&[x.word,x.hanzi].some(t=>normalize(t)===normalize(part)));$("lookup").textContent=w?w.word+" → "+w.meaning:"Chưa có từ này trong danh sách."}}box.append(s)}}
function clearReading(){readingId=null;$("readTitle").value="";$("readContent").value="";$("deleteReading").hidden=true;$("readingDisplay").replaceChildren()}
$("newReading").onclick=clearReading;
$("saveReading").onclick=async()=>{const title=$("readTitle").value.trim(),content=$("readContent").value.trim(),language=$("readLang").value;if(!title||!content){toast("Nhập tên và nội dung bài.");return}let r=state.readings.find(x=>x.id===readingId);if(!r){r={id:state.nextReadingId++};state.readings.push(r)}Object.assign(r,{title,content,language,updated_at:new Date().toISOString()});readingId=r.id;$("deleteReading").hidden=false;displayReading(content,language);if(await persist()){renderReadings();toast("Đã lưu bài đọc")}};
$("deleteReading").onclick=async()=>{if(readingId!==null&&confirm("Xóa bài đọc này?")){state.readings=state.readings.filter(r=>r.id!==readingId);clearReading();await persist();renderReadings()}};
$("readAll").onclick=()=>speak($("readContent").value,$("readLang").value);
$("readSelection").onclick=()=>{const t=String(window.getSelection()).trim();if(t)speak(t,$("readLang").value);else toast("Hãy bôi đen nội dung bài đọc trước.")};
$("stopSpeech").onclick=()=>{if("speechSynthesis" in window)speechSynthesis.cancel()};
function renderPlan(){const lang=$("planLang").value, pool=filtered(lang,"all"),done=pool.filter(w=>w.study_count>0).length,due=pool.filter(w=>w.due&&w.due<=today()).length,correct=pool.filter(w=>w.mastered===1).length;const b=$("planSummary");b.replaceChildren(el("h3","Tiến độ"),el("p","Đã học "+done+" / "+pool.length+" từ · Đã thuộc "+correct),el("p","Đến hạn ôn: "+due));const bar=el("progress");bar.max=pool.length||1;bar.value=done;bar.style.width="100%";b.append(bar);if($("planDate").value){const days=Math.max(1,Math.ceil((new Date($("planDate").value+"T23:59:59")-new Date())/86400000));b.append(el("p","Còn "+days+" ngày · Khoảng "+Math.ceil((pool.length-done)/days)+" từ mới/ngày để hết lượt đầu."))}}
function loadPlan(){const p=state.plan||{};$("planLang").value=p.language||"all";$("planMinutes").value=p.minutes||30;$("planDate").value=p.date||"";$("noteDate").value=today();loadNote()}
function loadNote(){$("noteText").value=state.notes[$("noteDate").value]||""}
$("noteDate").onchange=loadNote;$("planLang").onchange=renderPlan;
$("savePlan").onclick=async()=>{state.plan={language:$("planLang").value,minutes:Number($("planMinutes").value)||30,date:$("planDate").value};if(await persist()){renderPlan();toast("Đã lưu kế hoạch")}};
$("saveNote").onclick=async()=>{const d=$("noteDate").value;if(!d)return;state.notes[d]=$("noteText").value;if(await persist())toast("Đã lưu ghi chú")};
function query(db,sql){const r=db.exec(sql);if(!r.length)return [];return r[0].values.map(row=>Object.fromEntries(r[0].columns.map((c,i)=>[c,row[i]])))}
function tableExists(db,name){return query(db,"SELECT name FROM sqlite_master WHERE type='table'").some(x=>x.name===name)}
function getSQL(){if(!SQL)throw Error("Thư viện SQLite chưa sẵn sàng. Hãy mở ứng dụng qua địa chỉ web.");return SQL}
async function importFile(file){
 let incoming,bytes=null;
 if(/\.json$/i.test(file.name)){incoming=JSON.parse(await file.text());if(!Array.isArray(incoming.words))throw Error("JSON không đúng định dạng");}
 else {bytes=new Uint8Array(await file.arrayBuffer());const db=new (getSQL().Database)(bytes);try{
  if(!tableExists(db,"vocabulary"))throw Error("Không tìm thấy bảng vocabulary.");
  const words=query(db,"SELECT * FROM vocabulary"),readings=tableExists(db,"reading_texts")?query(db,"SELECT * FROM reading_texts"):[],notes={};
  if(tableExists(db,"calendar_notes"))for(const n of query(db,"SELECT * FROM calendar_notes"))notes[n.note_date]=n.note||"";
  incoming={words,readings,notes,plan:{}};
  if(tableExists(db,"mobile_settings")){const m=query(db,"SELECT payload FROM mobile_settings WHERE id=1")[0];if(m){const extra=JSON.parse(m.payload);incoming.plan=extra.plan||{};for(const w of words)w.due=extra.due?.[w.id]||""}}
 }finally{db.close()}}
 if(!incoming.words.every(w=>Number.isInteger(w.id)&&w.id>0&&typeof w.word==="string"))throw Error("Dữ liệu từ vựng không hợp lệ.");
 if(new Set(incoming.words.map(w=>w.id)).size!==incoming.words.length)throw Error("Trùng ID trong dữ liệu.");
 if(!confirm("Thay dữ liệu hiện tại bằng "+incoming.words.length+" từ? Hãy xuất bản sao trước nếu cần."))return;
 const oldState=state,oldSource=source;
 state={words:incoming.words,readings:incoming.readings||[],notes:incoming.notes||{},plan:incoming.plan||{},nextId:Math.max(0,...incoming.words.map(w=>w.id))+1,nextReadingId:Math.max(0,...(incoming.readings||[]).map(r=>r.id))+1};source=bytes;
 if(!await persist()){state=oldState;source=oldSource;return}
 resetViews();toast("Đã nhập dữ liệu");navigate("words");
}
$("importFile").onchange=async e=>{const f=e.target.files[0];if(f)try{await importFile(f)}catch(err){toast("Lỗi nhập: "+err.message)}finally{e.target.value=""}};
function createDb(){
 const db=source?new (getSQL().Database)(source):new (getSQL().Database)();
 db.run(`CREATE TABLE IF NOT EXISTS vocabulary (id INTEGER PRIMARY KEY AUTOINCREMENT,language TEXT NOT NULL,word TEXT NOT NULL,meaning TEXT NOT NULL,example TEXT DEFAULT '',example_meaning TEXT DEFAULT '',created_at TEXT DEFAULT '',learned INTEGER DEFAULT 0,study_count INTEGER DEFAULT 0,remembered INTEGER DEFAULT 0,mastered INTEGER DEFAULT NULL,mastery_reading INTEGER DEFAULT NULL,mastery_script INTEGER DEFAULT NULL,mastery_production INTEGER DEFAULT NULL,hanzi TEXT DEFAULT '',readings TEXT DEFAULT '',word_type TEXT DEFAULT 'Khác',topic TEXT DEFAULT '')`);
 const columns=new Set(query(db,"PRAGMA table_info(vocabulary)").map(c=>c.name));
 const fields=wordFields.filter(c=>columns.has(c)&&c!=="id");
 const existing=new Set(query(db,"SELECT id FROM vocabulary").map(x=>x.id)),current=new Set(state.words.map(w=>w.id));
 const del=db.prepare("DELETE FROM vocabulary WHERE id=?");for(const id of existing)if(!current.has(id))del.run([id]);del.free();
 const update=db.prepare("UPDATE vocabulary SET "+fields.map(c=>c+"=?").join(",")+" WHERE id=?");
 const insert=db.prepare("INSERT INTO vocabulary (id,"+fields.join(",")+") VALUES ("+Array(fields.length+1).fill("?").join(",")+")");
 for(const w of state.words){const vals=fields.map(c=>w[c]??(c==="mastered"||c.startsWith("mastery_")?null:["learned","study_count","remembered"].includes(c)?0:""));if(existing.has(w.id))update.run([...vals,w.id]);else insert.run([w.id,...vals])}update.free();insert.free();
 db.run("CREATE TABLE IF NOT EXISTS reading_texts (id INTEGER PRIMARY KEY AUTOINCREMENT,language TEXT NOT NULL,title TEXT NOT NULL,content TEXT NOT NULL,recording_path TEXT DEFAULT '',created_at TEXT,updated_at TEXT)");
 const rc=new Set(query(db,"PRAGMA table_info(reading_texts)").map(c=>c.name)), rf=["language","title","content","recording_path","created_at","updated_at"].filter(c=>rc.has(c));
 const re=new Set(query(db,"SELECT id FROM reading_texts").map(x=>x.id)),keep=new Set(state.readings.map(r=>r.id));
 for(const id of re)if(!keep.has(id))db.run("DELETE FROM reading_texts WHERE id=?",[id]);
 for(const r of state.readings){const vals=rf.map(c=>r[c]||"");if(re.has(r.id))db.run("UPDATE reading_texts SET "+rf.map(c=>c+"=?").join(",")+" WHERE id=?",[...vals,r.id]);else db.run("INSERT INTO reading_texts (id,"+rf.join(",")+") VALUES ("+Array(rf.length+1).fill("?").join(",")+")",[r.id,...vals])}
 db.run("CREATE TABLE IF NOT EXISTS calendar_notes (note_date TEXT PRIMARY KEY,note TEXT NOT NULL DEFAULT '',updated_at TEXT DEFAULT '')");
 for(const [d,n] of Object.entries(state.notes))db.run("INSERT OR REPLACE INTO calendar_notes (note_date,note,updated_at) VALUES (?,?,?)",[d,n,new Date().toISOString()]);
 db.run("CREATE TABLE IF NOT EXISTS mobile_settings (id INTEGER PRIMARY KEY,payload TEXT NOT NULL)");
 db.run("INSERT OR REPLACE INTO mobile_settings (id,payload) VALUES (1,?)",[JSON.stringify({plan:state.plan,due:Object.fromEntries(state.words.filter(w=>w.due).map(w=>[w.id,w.due]))})]);
 return db;
}
async function download(data,name,type){
 const blob=new Blob([data],{type});
 if(navigator.share&&navigator.canShare){const files=[new File([blob],name,{type})];if(navigator.canShare({files})){try{await navigator.share({files});return}catch(e){if(e.name==="AbortError")return}}}
 const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
$("exportDb").onclick=()=>{try{const db=createDb();try{download(db.export(),"vocab.db","application/vnd.sqlite3")}finally{db.close()}}catch(e){toast("Lỗi xuất: "+e.message)}};
$("exportJson").onclick=()=>download(JSON.stringify(state,null,2),"vocab-backup.json","application/json");
function resetViews(){closeEditor();clearReading();refreshTopics();renderWords();renderReadings();loadPlan();renderPlan();$("studyArea").hidden=true;$("quizArea").hidden=true;updateStatus()}
async function init(){
 for(const id of ["langFilter","studyLang","quizLang","planLang"])fillLang(id);
 for(const id of ["editLang","readLang"])fillLang(id,false);
 try{storage=await openStorage();state=(await storeGet("state"))||state;source=(await storeGet("source"))||null;resetViews()}catch(e){$("status").textContent="Không mở được bộ nhớ";toast("Hãy cho phép lưu dữ liệu trang web.")}
 try{SQL=await initSqlJs({locateFile:f=>f});}catch(e){toast("Không tải được SQLite. Hãy tải lại khi có mạng.")}
}
init();
if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("./sw.js").catch(()=>{});
