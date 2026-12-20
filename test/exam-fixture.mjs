// Synthetic test data only; the real exam bank is deployed privately.
import { PEOPLE } from '../exam-engine.mjs';
export const bank={version:"4.3",total_questions:200,sections:PEOPLE.map((person,p)=>({person,count:100,questions:Array.from({length:100},(_,i)=>{const key=p+'-'+i;return{id:'v4-test-'+key,fact_id:'test-'+key,question:'测试题 '+key+'：选择模拟值',options:{A:'模拟甲'+key,B:'模拟乙'+key,C:'模拟丙'+key,D:'模拟丁'+key},answer:'A',answer_text:'模拟甲'+key,topic:'测试主题',source_url:'https://www.bilibili.com/video/BVTEST'+p+i+'/',source_type:'public_index',source_rating:null}})}))};
