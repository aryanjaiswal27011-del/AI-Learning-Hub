import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'ai_learning_hub.db'));
db.exec(`PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS lessons (id TEXT PRIMARY KEY, category TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, content TEXT NOT NULL, minutes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS progress (lesson_id TEXT PRIMARY KEY REFERENCES lessons(id), completed INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS quiz_questions (id TEXT PRIMARY KEY, prompt TEXT NOT NULL, answers_json TEXT NOT NULL, correct_answer_id TEXT NOT NULL, explanation TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS quiz_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, question_id TEXT NOT NULL REFERENCES quiz_questions(id), answer_id TEXT NOT NULL, is_correct INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
const lessonSeed = [
 ['ai-basics','Foundations','What is artificial intelligence?','A simple introduction to AI and the kinds of tasks it can help with.','Artificial intelligence (AI) describes computer systems that perform tasks that usually need human judgment, such as recognizing patterns, understanding language, or making recommendations. AI does not think or understand exactly as a person does. It follows methods created by people and works from data and instructions.',3],
 ['machine-learning','Foundations','How does machine learning work?','Learn how examples help a computer find patterns.','Machine learning is one way to build AI. A model is shown examples and adjusts its internal settings to find patterns that help with a task. For example, it can learn to sort pictures of cats and dogs from labeled examples. Its answers can still be wrong, especially when new examples differ from its training examples.',4],
 ['generative-ai','AI tools','What is generative AI?','See how AI tools produce text, images, and other content.','Generative AI systems produce new content based on patterns learned during training. A text tool predicts a likely continuation from the prompt and context. The result can sound confident while containing mistakes, so check important claims and sources.',4],
 ['prompts','AI tools','Writing a useful prompt','Give an AI tool enough context to make its answer more useful.','A prompt is the instruction or question you give an AI system. State your goal, include helpful context, and say what kind of answer you want. You can refine the prompt after seeing the first result. Avoid sharing private information that the tool does not need.',3],
 ['bias-and-data','Responsible AI','Why data matters','Understand how examples affect an AI system’s answers.','AI systems learn patterns from data selected by people. If some people or situations appear less often, the system may work less well for them. Test results with different examples and be careful when a tool is used for decisions that affect people.',4],
 ['check-the-answer','Responsible AI','Check an AI answer','Use a simple routine before relying on generated content.','Treat generated content as a draft. Verify facts with trustworthy sources, check calculations independently, and use human judgment for important decisions. AI can save time, but it can also make up details or miss context.',3]
];
const questionSeed = [
 ['q1','Which statement best describes AI?',[['a','A computer system that can perform tasks such as finding patterns or working with language'],['b','A person inside a computer'],['c','A guarantee that every answer is correct']],'a','AI systems can help with tasks such as finding patterns or working with language, but their answers are not guaranteed to be correct.'],
 ['q2','What helps a machine-learning model find patterns?',[['a','Examples and data'],['b','A louder computer'],['c','Turning off its instructions']],'a','Machine-learning models use examples and data to learn patterns for a task.'],
 ['q3','What should you do with an important claim from a generative AI tool?',[['a','Check it with a trustworthy source'],['b','Assume it is right if it sounds certain'],['c','Copy it without reading']],'a','AI generated text can contain mistakes, so verify important claims with trustworthy sources.'],
 ['q4','Which prompt is most useful?',[['a','A clear goal with relevant context and a requested format'],['b','A single vague word'],['c','A message containing private details unrelated to the task']],'a','A clear goal, relevant context, and a requested format help the tool respond to what you need.']
];
const insertLesson=db.prepare('INSERT OR IGNORE INTO lessons VALUES(?,?,?,?,?,?)');
for(const row of lessonSeed) insertLesson.run(...row);
const insertQuestion=db.prepare('INSERT OR IGNORE INTO quiz_questions VALUES(?,?,?,?,?)');
for(const [id,prompt,answers,correct,explanation] of questionSeed) insertQuestion.run(id,prompt,JSON.stringify(answers.map(([answerId,text])=>({id:answerId,text}))),correct,explanation);

const json=(res,status,payload)=>{const body=JSON.stringify(payload);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(body),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body)};
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',chunk=>{data+=chunk;if(data.length>65536){reject(new Error('Request too large'));req.destroy()}});req.on('end',()=>{try{resolve(data?JSON.parse(data):{})}catch{reject(new Error('Invalid JSON body'))}});req.on('error',reject)})}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 try{
  if(req.method==='GET'&&url.pathname==='/api/lessons'){
   const rows=db.prepare('SELECT id,category,title,summary,content,minutes FROM lessons ORDER BY rowid').all();
   const done=db.prepare('SELECT lesson_id FROM progress WHERE completed=1').all().map(r=>r.lesson_id);
   return json(res,200,{lessons:rows,completed:done});
  }
  if(req.method==='POST'&&url.pathname==='/api/progress'){
   const b=await readBody(req);if(typeof b.lesson_id!=='string'||!db.prepare('SELECT 1 FROM lessons WHERE id=?').get(b.lesson_id))return json(res,400,{error:'Choose a lesson from the list.'});
   if(typeof b.completed!=='boolean')return json(res,400,{error:'completed must be true or false.'});
   db.prepare('INSERT INTO progress(lesson_id,completed,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(lesson_id) DO UPDATE SET completed=excluded.completed,updated_at=CURRENT_TIMESTAMP').run(b.lesson_id,b.completed?1:0);
   return json(res,200,{ok:true});
  }
  if(req.method==='GET'&&url.pathname==='/api/quiz'){
   const rows=db.prepare('SELECT id,prompt,answers_json FROM quiz_questions ORDER BY rowid').all().map(r=>({id:r.id,prompt:r.prompt,answers:JSON.parse(r.answers_json)}));
   return json(res,200,{questions:rows});
  }
  if(req.method==='POST'&&url.pathname==='/api/quiz/answer'){
   const b=await readBody(req);const q=db.prepare('SELECT correct_answer_id,explanation,answers_json FROM quiz_questions WHERE id=?').get(b.question_id);
   if(!q)return json(res,404,{error:'Quiz question not found.'});
   const answerIds=JSON.parse(q.answers_json).map(x=>x.id);if(!answerIds.includes(b.answer_id))return json(res,400,{error:'Choose one of the listed answers.'});
   const correct=b.answer_id===q.correct_answer_id;
   db.prepare('INSERT INTO quiz_attempts(question_id,answer_id,is_correct) VALUES(?,?,?)').run(b.question_id,b.answer_id,correct?1:0);
   return json(res,200,{correct,correct_answer_id:q.correct_answer_id,explanation:q.explanation});
  }
  if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html')){
   const file=fs.readFileSync(path.join(here,'index.html'));res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':file.length,'X-Content-Type-Options':'nosniff'});return res.end(file);
  }
  return json(res,404,{error:'Not found'});
 }catch(err){if(!res.headersSent)json(res,500,{error:'The server could not complete that request.'});console.error(err.message)}
});
const port=Number(process.env.PORT||3000);
server.listen(port,'127.0.0.1',()=>console.log(`AI Learning Hub is running at http://127.0.0.1:${port}`));
process.on('SIGINT',()=>{server.close(()=>{db.close();process.exit(0)})});

