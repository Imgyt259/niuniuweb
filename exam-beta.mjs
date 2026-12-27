import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { validateBank, LEVELS, PEOPLE } from './exam-engine.mjs';

const hash=s=>crypto.createHash('sha256').update(s,'utf8').digest();
export function passwordStatus(provided, configured=process.env.NNCM_EXAM_BETA_PASSWORD) {
 if(typeof configured!=='string'||!configured.trim())return 503;
 if(typeof provided!=='string'||provided.length>128||!crypto.timingSafeEqual(hash(provided),hash(configured)))return 403;
 return 200;
}
export function levelRequiresPassword(level,env=process.env){
 if(level==='graduate')return true;
 const configured=env.NNCM_EXAM_BETA_PASSWORD;
 return typeof configured==='string'&&configured.trim().length>0;
}
export function levelPasswordStatus(level,provided,env=process.env){
 if(level==='graduate')return passwordStatus(provided,env.NNCM_GRAD_EXAM_BETA_PASSWORD||'');
 if(!levelRequiresPassword(level,env))return 200;
 return passwordStatus(provided,env.NNCM_EXAM_BETA_PASSWORD||'');
}
export const isCurrentQuestion=q=>typeof q?.id==='string'&&q.id.startsWith('v4-');
export function publicQuestions(questions){return questions.map(({id,person,question,options,topic,type,points,blanks})=>({id,person,question,options,topic,...(type?{type}:{}),...(points?{points}:{}),...(Array.isArray(blanks)?{blank_count:blanks.length}:{})}));}
export function pendingMetadata(row){return row?{id:row.id,level:row.level,started_at:Number(row.started_at),expires_at:Number(row.expires_at)}:null}
export function publicHistoryResult(result){if(!result||typeof result!=='object')return {};const {review,candidate,...summary}=result;return summary;}
const cached=new Map();
export function loadPrivateExamPool(file=process.env.NNCM_EXAM_BANK_PATH, appDir=process.cwd(), forbiddenDirs=[],kind='resident'){
 if(!file||!path.isAbsolute(file))throw Error('Private bank path required');
 const real=fs.realpathSync(file);
 // Never use a tracked repository file or anything in served content.
 const app=fs.realpathSync(appDir);
 if(real===app||real.startsWith(app+path.sep))throw Error('Bank must live outside application root');
 for(const dir of forbiddenDirs){if(fs.existsSync(dir)){const blocked=fs.realpathSync(dir);if(real===blocked||real.startsWith(blocked+path.sep))throw Error('Bank cannot be in served uploads');}}
 const stat=fs.statSync(real);
 if(!stat.isFile()||stat.size>5*1024*1024)throw Error('Invalid private bank');
 const cacheKey=kind+':'+real, previous=cached.get(cacheKey);
 if(previous?.mtime===stat.mtimeMs&&previous.size===stat.size)return previous.pool;
 const bank=JSON.parse(fs.readFileSync(real,'utf8'));
 if(!/^4\.\d+$/.test(String(bank.version))||Number(String(bank.version).split('.')[1])<3)throw Error('Use refined version 4.3 or newer');
 const pool=validateBank(bank,{graduate:kind==='graduate'});
 const graduate=kind==='graduate';
 if(pool.length<(graduate?LEVELS.graduate.count:120)||(!graduate&&PEOPLE.some(p=>pool.filter(q=>q.person===p).length<60))||!pool.every(q=>isCurrentQuestion(q)&&q.id.startsWith('v4-grad-')===graduate))throw Error('Private bank version/size/type invalid');
 cached.set(cacheKey,{mtime:stat.mtimeMs,size:stat.size,pool});return pool;
}
