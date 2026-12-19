// Run with node test.cjs <path-to-vocab.db> from this directory.
const fs=require("fs"),vm=require("vm"),assert=require("assert");
const init=require("./sql-wasm.js");
(async()=>{
 const SQL=await init({locateFile:f=>require("path").join(__dirname,f)});
 const bytes=new Uint8Array(fs.readFileSync(process.argv[2]));
 const original=new SQL.Database(bytes);
 const result=original.exec("SELECT * FROM vocabulary");
 assert(result.length && result[0].values.length>0);
 const mock={document:{querySelectorAll:()=>[],getElementById:()=>({addEventListener:()=>{}})},navigator:{},window:{},console};
 vm.createContext(mock);
 const app=fs.readFileSync(__dirname+"/app.js","utf8").replace(/\ninit\(\);[\s\S]*$/,"");
 vm.runInContext(app,mock);
 mock.SQL=SQL;mock.bytes=bytes;
 vm.runInContext(`SQL=globalThis.SQL;source=bytes;
 const testDb=new SQL.Database(bytes);
 state.words=query(testDb,"SELECT * FROM vocabulary");
 state.readings=tableExists(testDb,"reading_texts")?query(testDb,"SELECT * FROM reading_texts"):[];
 state.notes={};state.plan={};testDb.close();
 state.words[0].meaning="Kiểm tra xuất";
 state.words.push({...state.words[0],id:Math.max(...state.words.map(w=>w.id))+1,word:"test"});
 const out=createDb();
 if(query(out,"SELECT meaning FROM vocabulary WHERE id="+state.words[0].id)[0].meaning!=="Kiểm tra xuất")throw Error("Update failed");
 const exported=out.export();out.close();
 const check=new SQL.Database(exported);
 if(query(check,"SELECT COUNT(*) AS n FROM vocabulary")[0].n!==state.words.length)throw Error("Count mismatch");
 check.close();`,mock);
 original.close();console.log("SQLite import, edit, insert and export: OK");
})().catch(e=>{console.error(e);process.exitCode=1});
