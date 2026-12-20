import { randomInt, createHash } from 'node:crypto';
export const LEVELS = Object.freeze({
 calf:{count:10,reward:10,label:'初级牛犊认证',certificate:'牛牛宇宙居住证'},
 satellite:{count:20,reward:20,label:'卫星通行证',certificate:'牛牛宇宙卫星通行证'},
 planet:{count:40,reward:40,label:'行星通行证',certificate:'牛牛宇宙行星通行证'},
 star:{count:50,reward:50,label:'恒星通行证',certificate:'牛牛宇宙恒星通行证'}
});
export const LEVEL_ORDER=Object.keys(LEVELS);
export const PEOPLE=['DANK1NG','Karsamzing苏弟'];
export const KEYS=['A','B','C','D'];
export function prerequisites(level,passed){let index=LEVEL_ORDER.indexOf(level);return index>=0 && LEVEL_ORDER.slice(0,index).every(x=>passed.includes(x));}
export function shuffle(input){const a=[...input];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a;}
export function validateBank(bank){
 const pool=(bank.sections||[]).flatMap(s=>(s.questions||[]).map(q=>({...q,person:s.person})));
 const ids=new Set(), stems=new Set();
 for(const q of pool){const stem=q.question.normalize('NFKC').replace(/[\p{P}\s]/gu,'');
 const vals=KEYS.map(k=>String(q.options?.[k]||'').trim());
 if(!PEOPLE.includes(q.person)||ids.has(q.id)||stems.has(stem)||vals.some(v=>!v)||new Set(vals.map(v=>v.toLowerCase())).size!==4||q.options[q.answer]!==q.answer_text||!/^https:\/\/www\.bilibili\.com\/video\/BV[\w]+\/$/.test(q.source_url))throw Error('Invalid exam question '+q.id);
 ids.add(q.id);stems.add(stem);}
 if(PEOPLE.some(p=>pool.filter(q=>q.person===p).length<25))throw Error('Insufficient balanced bank');
 return pool;
}
export function draw(pool,count){if(!Number.isInteger(count)||count%2||count<2)throw Error('Invalid count');return shuffle(PEOPLE.flatMap(p=>{const group=shuffle(pool.filter(q=>q.person===p));if(group.length<count/2)throw Error('Insufficient bank');return group.slice(0,count/2)})).map(q=>{
 const order=shuffle(KEYS),options=Object.fromEntries(KEYS.map((k,i)=>[k,q.options[order[i]]]));
 return {...q,options,answer:KEYS[order.indexOf(q.answer)]};
});}
export function grade(review,attemptId){
 const correct=review.filter(q=>q.is_correct).length,total=review.length,score=Math.round(100*correct/total),passed=correct*5>=total*4,perfect=correct===total;
 const feedback=perfect?'你真的断了…':passed?'你真会啊':correct*2>=total?'鼓励鼓励…':correct*10>=total*3?'你懂条毛':'你就不会';
 function group(key){const m=new Map();for(const q of review){const k=q[key]||'经典名场面';const v=m.get(k)||{total:0,correct:0};v.total++;v.correct+=Number(q.is_correct);m.set(k,v);}return [...m].map(([name,v])=>({[key]:name,...v,accuracy:Math.round(100*v.correct/v.total)}));}
 const stats=group('person'),topics=group('topic');
 const d=stats.find(x=>x.person===PEOPLE[0])?.accuracy||0,s=stats.find(x=>x.person===PEOPLE[1])?.accuracy||0;
 const archetype=perfect?'legend':score<30?'rookie':score<50?'lurker':Math.abs(d-s)>=25?(d>s?'egg':'bull'):score>=80?'dual':'learner';
 const variants={
 legend:[['双核结晶终极体','蛋牛同频，错题区今日失业。'],['宇宙考子毕业生','连两位主角都想找你补档。'],['蛋牛活体切片库','这一场切片雷达全开。']],
 rookie:[['开机中的小牛犊','进度条刚加载，先把几支经典切片补起来。'],['弹幕迷路小铁蛋','看热闹不丢人，补档后再战。']],
 lurker:[['潜水区白字考子','看过不少热闹，梗点还没完全连起来。'],['路边补档牛','眼熟是真的，答案有点摇摆。']],
 egg:[['铁蛋专线考子','蛋系题更稳，牛系切片还有惊喜。'],['紫色舞步收藏家','蛋系名场面优先加载，牛线待补档。']],
 bull:[['牛人研究专员','牛系梗点捕捉稳定，蛋线还能继续补。'],['冷静得像牛的考子','牛线答得拿手，铁蛋分支待解锁。']],
 dual:[['双核结晶巡航员','蛋与牛都接得住，双线表现均衡。'],['彩字候补双栖考子','两个直播间的梗基本都能接上。']],
 learner:[['半熟梗雷达','有些梗已经熟透，错题就是下一站。'],['菜字逆袭预备役','名场面记得不少，再补几个坑就稳了。']]
 };
 const choices=variants[archetype],pick=createHash('sha256').update(String(attemptId)).digest()[0]%choices.length;
 return {score,passed,perfect,feedback,personality:choices[pick][0],personality_copy:choices[pick][1],portrait:archetype,person_stats:stats,topic_stats:topics};
}
