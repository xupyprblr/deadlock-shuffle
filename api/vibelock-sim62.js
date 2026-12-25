// Vibelock 6.2: расчёт боя прошлой версии. Нужен серверу комнат, пока на основном сайте стоит 6.2 (api/vibelock.js). После релиза 7.0 удалить.
// World units are metres. This simulation has no DOM dependencies.
const PI=Math.PI, {sin,cos,hypot,abs,min,max,sqrt,atan2}=Math, clamp=(n,l,h)=>max(l,min(h,n)),mix=(a,b,t)=>a+(b-a)*t;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(hypot(...a)||1)),up=[0,1,0];
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z), pos=(a,h=0)=>[a.x,a.y+h,a.z], aimDir=(y,p)=>[sin(y)*cos(p),sin(p),cos(y)*cos(p)], right=y=>[cos(y),0,-sin(y)],sign=t=>t?-1:1;
const TICK=1/60,WAVE=1200,BASE=33,LANE=12,TOWER_RANGE=15;
const COST=[1,2,5], STARTS=[800,1100,2000,3800], SLOTS=['1','2','3','4'];
const SKILLS=[
 [
 ['Апперкот','Подбрасывает группу впереди. При посадке урон получают соседи, а стрельба замедляется у всех врагов. Alt + 1 — только свои крипы.',
 'Перезарядка 5 с вместо 10 с','Попадание по герою ускоряет разгон пушки, удваивает дальность и даёт 30% урона на 9 с','Удар по герою возвращает крюк и лечит на 18% недостающего здоровья'],
 ['Мина','Прилипает к цели до взрыва через 3,5 с. Попадания по герою и убийства навсегда усиливают мину. СКМ ставит её на себя, Alt + 2 — на своего крипа.',
 'Перезарядка 6 с вместо 10 с','Ещё 85 урона за взрыв','После установки на 6 с прибавляет 5 м/с и сокращает новые эффекты контроля на 25%'],
 ['Якорь','Выстреливает захватом и подтягивает первого противника. Alt + 3 цепляет своего крипа. Можно назначить мину на 2 во время возврата.',
 'Пули по пойманной цели наносят на 20% больше урона в течение 6 с','Дальность 60 м вместо 30 м','Перезарядка 5 с вместо 10 с'],
 ['Луч','После разогрева выпускает управляемый луч на 5 с. Замедляет врагов, обжигает зону контакта. В воздухе удерживает высоту. Снова нажми 4, чтобы прервать.',
 'Перезарядка 32 с вместо 42 с','Дополнительно 85 урона в секунду','Возвращает 65% урона по герою и 20% по крипам в виде здоровья']
 ],[
 ['Смола','Распыляет смесь веером на 19 м. Наносит урон, на 4 с замедляет, на 8 с усиливает входящий урон на 16%.',
 'Второй заряд','20% вампиризма по покрытым смолой целям','Урон по цели увеличивается на 33% вместо 16%, лечение цели слабее на 33%'],
 ['Форсаж','Огненный бег оставляет жгучий след. Удерживай W для ускорения и поворачивай мышью. Снижает замедление вдвое. Повторное нажатие останавливает бег.',
 'Перезарядка 10 с вместо 16 с','След горит на 1 с дольше и наносит на 20 больше урона в секунду','Ещё два заряда'],
 ['Тление','Пассивно. Попадания копят жар, в голову — быстрее. При заполнении цель горит. Пули продлевают горение, умения обновляют его.',
 'Дополнительно 16 урона в секунду','Горящая цель наносит на 35% меньше урона способностями','Горение длится на 3 с дольше'],
 ['Вспышка','Через 3,25 с вокруг героя проходит ударная волна, которая оглушает врагов. Можно двигаться и применять форсаж. Оглушение не прерывает отсчёт.',
 'Дополнительно 100 урона','Перезарядка 32 с вместо 52 с, взрыв лечит на величину урона','Радиус 14 м вместо 9 м, оглушение дольше на 0,9 с, выше урон']
 ]];
const HEROES=[
 {name:'Буксир',hp:750,mag:44,power:17,rate:.092,speed:6.5,reload:1.55,skills:SKILLS[0].map(x=>x[0])},
 {name:'Искра',hp:630,mag:38,power:14,rate:.1,speed:7.45,reload:1.32,skills:SKILLS[1].map(x=>x[0])}];
SKILLS.push([
 ['Сонная игла','Бросок на 28 м. Наносит 49 магического урона и усыпляет на 2,6 с. Урон будит цель спустя 0,25 с. Не снимает маскировку.','Цель получает на 12% больше урона от пуль в течение 6 с','Сон дольше на 1 с и 12 меток фокуса','Перезарядка 8 с вместо 14 с, пробуждение замедляет'],
 ['За кулисами','Исчезни в дыму на 6 с. Скорость +3 м/с. В радиусе 6 м тебя видно. Выстрел, удар или полученный урон снимают маскировку.','Ещё +2 м/с в дыму','Второй заряд','Снимает замедление и корни. После выхода 25% вампиризма от пуль на 4 с'],
 ['Фокус','Пассивно. Попадания на 6 с ставят метки, в голову сразу три. Каждая добавляет 0,36 к урону пули по этой цели. Предел 40, по башне 18. По обычным крипам пули с фокусом наносят на 26% больше урона.','Каждые 20 меток дают 42 магического урона и замедляют','До 80 меток на бойцах, время действия 11 с','Урон каждой метки растёт до 0,52'],
 ['На бис','3,5 с веди автоматический огонь в секторе 65° перед собой на 16 м. Уклонение от пуль 25%. Повторное нажатие отменяет.','+4 урона за попадание','Темп огня выше на 25%','Уклонение 50%, перезарядка 34 с вместо 50 с']
],[
 ['Хор праха','Выпусти 4 черепа на 10 с. Они кусают врагов и летят за целью луча. Гибель крипа в 16 м сокращает откат на 1,33 с, героя — на 2 с.','Гибель крипа рядом лечит на 16, героя — на 23','Черепа замедляют при попадании','Ещё два черепа и 4 с жизни'],
 ['Мёртвая хватка','Ряд рук на 5 с. Враг получает 50 магического урона и не может двигаться 1,15 с. Выходит один мертвец. Alt + 2 разворачивает ряд.','Длительность +3 с','Длина 11 м вместо 7 м и +45 урона','Ещё один мертвец, корни на 1,8 с, перезарядка 10 с'],
 ['Десятина','Пассивно. Луч на 5 с крадёт у врага по 1% урона оружия и сопротивления магии за такт. Предел 8 зарядов.','Каждый заряд также крадёт 1% силы магии','Кража урона оружия удваивается','Удары призванных существ также крадут силы'],
 ['Погост','Поставь надгробие на 16 с. Каждые 4 с из него выходит мертвец. Он бьёт крипов, взрывается у героя или башни и замедляет. Два тяжёлых удара ломают надгробие.','Мертвецы бегут на 35% быстрее','Погост стоит 24 с, перезарядка 38 с вместо 54 с','Взрыв наносит на 55 больше урона']
]);
HEROES.push({name:'Вуаль',hp:629,mag:52,power:10.8,rate:.067,speed:7.8,reload:1.43,skills:SKILLS[2].map(x=>x[0])},
 {name:'Звонарь',hp:602,mag:42,power:9.2,rate:.1,speed:6.95,reload:1.46,skills:SKILLS[3].map(x=>x[0])});
const stores=[0,1].map(t=>({x:-7.42*sign(t),z:-34.12*sign(t),y:0,t}));
const categories=['Живучесть','Оружие','Спиритизм'],tints=['#8fe7a6','#ffc16d','#cbabff'];
const goods=[
 ['Запас здоровья','+145 к максимальному здоровью.','M16 28 4 16C-3 6 10 0 16 9 23 0 35 6 28 16ZM8 15H13L16 11 19 19 21 15H25'],
 ['Запас сил','+1 деление выносливости.','M19 2 6 18H14L11 30 26 12H18ZM5 8H10M21 25H27'],
 ['Вампиризм оружия','Лечит на 19% урона пуль по бойцам.','M9 19V9L13 3 17 9V19ZM8 23H17M24 13Q14 28 24 28Q33 28 24 13Z'],
 ['Духовный вампиризм','Лечит на 21% магического урона по бойцам.','M16 2Q35 24 16 29Q-3 24 16 2ZM16 12V23M11 18H21'],
 ['Пулестойкость','Снижает урон пуль и ударов на 28%.','M16 3 28 7V14Q28 24 16 29Q4 24 4 14V7ZM12 19V13L16 8 20 13V19ZM12 22H20'],
 ['Духовная защита','Снижает магический урон на 30%.','M16 3 28 7V14Q28 24 16 29Q4 24 4 14V7ZM16 9 22 15 16 22 10 15Z'],
 ['Пиявка','+22% к вампиризму пуль и магии. +90 здоровья.','M27 5Q15 0 11 8Q7 16 18 18Q27 21 19 26Q8 31 4 19M23 7 28 5 27 11M16 8Q9 15 22 14'],
 ['Латные доспехи','−20% урона пуль. Каждая пятая пуля блокируется целиком.','M4 5 11 3 16 9 21 3 28 5 26 15 23 26 16 29 9 26 6 15ZM7 13 16 17 25 13M9 20 16 23 23 20M16 10V28'],
 ['Ближний бой','+22% урона пуль на дистанции до 12 м.','M3 8 11 16 3 24M29 8 21 16 29 24M16 5V11M16 21V27M16 15V17'],
 ['Скоростные патроны','+14% к скорострельности.','M7 15 17 5 26 4 25 13 15 23ZM12 10 20 18M3 23 7 19M7 28 11 24M15 29 18 26'],
 ['Дальний бой','+26% урона пуль за пределами 12 м. Дальность луча +4 м.','M4 16A12 12 0 1 0 28 16A12 12 0 1 0 4 16ZM16 2V11M16 21V30M2 16H11M21 16H30M15 16H17'],
 ['Мистический выстрел','Раз в 5 с пуля наносит ещё 52 магического урона.','M17 3 24 10 20 21 12 21 8 10ZM12 25H20M16 7V16M12 12H20M3 17V21M29 17V21'],
 ['В упор','До 9 м пули наносят на 36% больше и замедляют на 0,6 с.','M4 3 15 14 12 21 3 28 8 16ZM28 3 17 14 20 21 29 28 24 16ZM16 23V29'],
 ['Залповый огонь','Попадание даёт +42% к темпу огня и +2 м/с на 3 с. Раз в 8 с.','M4 23 4 12 7 8 10 12 10 23ZM13 20V8L16 3 19 8V20ZM22 23V12L25 8 28 12V23ZM7 27H25'],
 ['Рикошет','Пуля отскакивает ещё в две цели в радиусе 9 м с 48% урона.','M3 24 11 8 20 24 28 6M21 9 28 5 30 13M6 4H15M15 28H24'],
 ['Стеклянная пушка','+56% урона оружия. Входящий урон выше на 16%.','M2 11 9 4H23L30 11 16 29ZM2 11H30M18 5 13 14 19 16 15 27'],
 ['Сила духа','+13% магического урона.','M16 2Q14 12 4 16Q13 18 16 30Q18 19 28 16Q19 13 16 2ZM5 4V10M2 7H8'],
 ['Мистический всплеск','При магическом ударе от 45 добавляет 42 урона. Раз в 6 с.','M16 2 20 11 29 8 24 17 30 24 20 22 16 30 12 22 2 24 8 17 3 8 12 11ZM16 13V19M13 16H19'],
 ['Сокращение отката','Восстановление способностей занимает на 14% меньше времени.','M6 4H26M6 28H26M9 4Q9 13 16 16Q23 19 23 28M23 4Q23 13 16 16Q9 19 9 28M13 10H19'],
 ['Мистическая уязвимость','Магия на 5 с повышает последующий магический урон по цели на 18%.','M3 6 14 3 10 14 15 15 9 24Q3 19 3 6ZM29 6 19 3 16 11 23 14 15 28Q29 23 29 6Z'],
 ['Ускоренный откат','Время восстановления навыков −26%. Сочетается с сокращением отката.','M27 10A12 12 0 1 0 28 18M27 3V11H19M15 8V17L21 20M4 5H10'],
 ['Импульс пытки','Каждые 2,8 с наносит по 42 магического урона бойцам в радиусе 7 м.','M2 16H8L12 8 16 25 21 11 24 16H30M6 11Q16 -3 26 11M6 22Q16 34 26 22'],
 ['Безграничный дух','+41% магического урона, +110 здоровья и +1 м/с.','M16 16C-3 -10 -3 42 16 16C35 -10 35 42 16 16ZM16 3V8M16 24V29'],
 ['Нарастающая уязвимость','Магия добавляет по 5% к следующему магическому урону на 8 с. До 10 раз.','M4 26 16 18 28 26M4 18 16 10 28 18M4 10 16 2 28 10M16 24V30']
].map(([name,desc,path],id)=>({name,desc,path,id,cat:id>>3,price:800<<((id%8)>>1)}));
const owns=(a,id)=>!!a?.bag?.includes(id),wallet=a=>a.souls-(a.spent||0),cells=a=>owns(a,1)?4:3;
const inStore=a=>a.hp>0&&dist(a,stores[a.t])<=6.55&&a.y<3;
function trade(g,a,id,sale=false){
 if(!inStore(a)||!Number.isInteger(id)||!goods[id]||g.win!==-1||!a.bag)return false;
 let item=goods[id],cost=item.price;
 if(sale){
  if(!owns(a,id))return false;
  a.bag.splice(a.bag.indexOf(id),1);a.spent-=a.sandbox?cost:cost/2
 }else{
  if(owns(a,id)||a.bag.length>=8||wallet(a)<cost)return false;
  a.bag.push(id);a.spent+=cost;
 }
 let dh=({0:145,6:90,22:110}[id]||0)*(sale?-1:1);
 a.max+=dh;a.hp=clamp(a.hp+dh,1,a.max);
 if(id===1)a.energy=clamp(a.energy+(sale?-CELL:CELL),0,CELL*cells(a));
 return true
}
function shopAI(g,a){
 if(a.sandbox||!inStore(a)||wallet(a)<800)return;
 const path=[[9,0,8,11,4,13,22,6],[9,16,19,3,4,13,23,6],[9,0,8,2,4,12,14,6],[16,0,19,3,21,4,23,22]][a.type];
 for(let id of path)if(!owns(a,id)&&!trade(g,a,id))break
}

const MILESTONES=[850,1100,1500,2000,2500,3100,3800,...Array.from({length:28},(_,i)=>4250+i*450)];
function progress(){
 return {bag:[],spent:0,souls:800,level:0,ap:0,keys:1,ranks:[-1,-1,-1,-1],denies:0,bhits:0,bkills:0,bonus:0};
}
function readyToBuy(a,n){
 let r=a.ranks[n];return r<0?(n===3?a.souls>=3800:a.keys>0&&a.ranks.slice(0,3).filter(v=>v>=0).length<3):r<3&&a.ap>=COST[r];
}
function charges(a,n){if(a.type===2&&n===1&&a.ranks[1]>=2)return 2;return a.type===1?(n===0&&a.ranks[0]>0?2:n===1&&a.ranks[1]===3?3:1):1}
function cooldown(a,n){
 let r=a.ranks[n];
 let cd=(a.type===3?[18,r===3?10:16,0,r>=2?38:54]:a.type===2?[r===3?8:14,19,0,r===3?34:50]:a.type?[12,r>=1?10:16,0,r>=2?32:52]:[r>=1?5:10,r>=1?6:10,r===3?5:10,r>=1?32:42])[n];return cd*(owns(a,18)?.86:1)*(owns(a,20)?.74:1)
}
function upgrade(g,a,n){
 if(!Number.isInteger(n)||n<0||n>3||!readyToBuy(a,n))return false;
 let rank=a.ranks[n],q=charges(a,n);
 if(rank<0){if(n<3)a.keys--}else a.ap-=COST[rank];
 a.ranks[n]++;a.stock[n]+=charges(a,n)-q;
 a.cd[n]=min(a.cd[n],cooldown(a,n));
 g.fx.push(['learn',a.t,n,a.ranks[n]]);return true
}
function gain(g,a,num,p,why){
 a.souls+=num;
 if(why==='deny')a.denies++;
 let start=a.level;
 while(a.level<MILESTONES.length&&a.souls>=MILESTONES[a.level]){
  let s=MILESTONES[a.level++];
  if(s===3800)upgrade(g,a,3);
  else if(STARTS.includes(s))a.keys++;
  else a.ap++;
  let increase=vitalGain(a);a.max+=increase;if(a.hp>0)a.hp+=increase;
 }
 g.fx.push(['soul',a.t,num,p,why,start!==a.level]);
}
function soulDrop(g,m,killer,melee){
 const t=1-m.t,a=g.h[t];
 if(killer.hero)a.cs++;
 let value=200+min(80,10*Math.floor(g.tick/3600));
 let o={t,x:m.x,z:m.z,y:.32,age:0,value};
 g.orbs.push({...o,air:false,id:g.id++});
 if(melee&&killer.hero)gain(g,a,value,pos(m,1),'melee');
 else g.orbs.push({...o,y:m.y+1,oy:m.y+1,air:true,id:g.id++});
}
function airTarget(g,a,yaw,pitch,zoom,stop=50){
 let c=cameraFor(a,yaw,pitch,zoom),lim=solid(c.o,c.f,stop),hit=null;
 for(let b of g.orbs){
  if(!b.air||b.age<.14||b.taken||b.pending===a.t)continue;
  let v=sub(pos(b),c.o),l=dot(v,c.f);
  if(l>0&&l<lim&&dot(v,v)-l*l<.56*.56){hit=b;lim=l}
 }
 return hit
}
function claim(g,o,t,bullet=true){
 if(!o||o.taken||!o.air||o.age<.14)return;
 if(t!==o.t&&o.pending===undefined){o.pending=t;o.grace=g.tick+4;o.bullet=bullet;return}
 if(o.pending===t&&g.tick<o.grace)return;
 let a=g.h[t];o.taken=true;
 if(bullet){a.ammo=min(HEROES[a.type].mag,a.ammo+1);if(a.ammo)a.reload=0}
 gain(g,a,o.value,pos(o),t===o.t?'confirm':'deny')
}
function soulTick(g){
 for(let o of g.orbs){
  if(o.taken)continue;
  let owner=g.h[o.t];o.age+=TICK;
  if(!o.air){
   if(o.age>.24&&owner.hp>0&&dist(o,owner)<8.6){
    o.taken=true;gain(g,owner,o.value,pos(o),'ground')
   }else if(o.age>min(40,18+max(0,g.tick/3600-10)*2))o.taken=true;
  }else{
   o.y=o.oy+2.35*(1-Math.exp(-o.age*2.35));
   if(o.pending!==undefined){
    if(g.tick>=o.grace)claim(g,o,o.pending,o.bullet);
   }else if(o.age>1.45){
    if(owner.hp>0&&dist(owner,o)<42)gain(g,owner,o.value,pos(o),'auto');
    o.taken=true;
   }
  }
 }
 g.orbs=g.orbs.filter(o=>!o.taken)
}
function train(a){Object.assign(a,{ap:32,keys:0,souls:52000,sandbox:true,level:35,ranks:[0,0,0,0]});a.hp=a.max=HEROES[a.type].hp+35*vitalGain(a)}
function autoBuild(g,a){
 const order=a.type===3?[0,1,2,3]:a.type?[2,0,1,3]:[2,1,0,3];
 for(let k of order)if(a.ranks[k]===-1&&readyToBuy(a,k))upgrade(g,a,k);
 for(let tier=1;tier<4;tier++)for(let k of order)if(a.ranks[k]===tier-1&&readyToBuy(a,k))upgrade(g,a,k)
}
const bend=z=>3.5*sin(z*PI/33), span=z=>10.85+1.53*cos(.222*z), slope=z=>3.5*PI/33*cos(z*PI/33);
const blocks=[],scenery=[];
for(const s of [-1,1]){
 const place=(kind,offset,Z,width,depth,height)=>{
  const z=Z*s,x=bend(z)+offset*s;
  scenery.push({kind,x,z,s});blocks.push([x,z,width,depth,height,kind]);return [x,z]
 };
 const [X,Z]=place('cab',5.51,7.6,1.14,2.4,1.08);
 blocks.push([X,Z-.18*s,.967,1.22,1.79,'roof']);
 place('drum',-4.91,5.75,.545,.545,1.38);
 place('drum',-5.58,6.65,.545,.545,1.38);
 place('drum',-5.99,5.5,.545,.545,1.38);
 place('kiosk',-7.03,13.4,1.36,1.61,3.55);
 place('mail',6.32,14.55,.61,.53,1.41);
 place('metro',6.02,20.23,1.58,2.4,1.17);
 place('drum',-5.35,20,.545,.545,1.38);
 place('drum',-6.46,20.2,.545,.545,1.38);
 const [A,B]=place('sedan',-6.92,25.25,1.14,2.4,1.08);
 blocks.push([A,B-.18*s,.967,1.22,1.79,'roof']);
 place('kiosk',8.55,29.24,1.36,1.61,3.55);
 place('hydrant',-8.28,30.77,.37,.37,.98);
 place('hydrant',7.23,3.15,.37,.37,.98);
 place('phone',8.62,.35,.72,.74,2.9);
 place('mail',-5.7,1.05,.61,.53,1.41)
}
for(let p of stores)blocks.push([p.x,p.z,1.81,1.08,3.54,'store']);
const vitalGain=a=>a.type?11:13, bulletGain=a=>a.level*.014+(owns(a,15)?.56:0), spellGain=a=>a.level*.019+(owns(a,16)?.13:0)+(owns(a,22)?.41:0);
const reviveDelay=a=>5+.35*a.level;
const low=a=>a.hero?.593*(a.crouch||0):0;

function slab(o,d,b,lim){
 let n=0,f=lim;
 for(let i=0;i<3;i++){
  let a=(b[i]-o[i]),e=(b[i+3]-o[i]);
  if(abs(d[i])<1e-7){if(a>0||e<0)return lim;continue}
  let l=a/d[i],h=e/d[i]; n=max(n,min(l,h));f=min(f,max(l,h));if(n>f)return lim;
 }
 return n;
}
const boxes=blocks.map(([x,z,w,d,h])=>[x-w,0,z-d,x+w,h,z+d]);
for(let s of [-1,1])boxes.push([-1.6,0,s*BASE-1.6,1.6,6.6,s*BASE+1.6]);
function solid(o,d,limit,skipTower=-1){
 for(let i=0;i<boxes.length;i++){
  if(i===blocks.length+skipTower&&skipTower>=0)continue;
  limit=slab(o,d,boxes[i],limit);
 }
 if(d[1]<-.0001)limit=min(limit,-o[1]/d[1]);
 return limit;
}
function cameraFor(a,yaw=a.yaw,pitch=a.pitch,zoom=0){
 const f=aimDir(yaw,pitch),r=right(yaw),u=cross(f,r);
 const pivot=pos(a,(a.type?1.66:1.84)-low(a)),offset=add(add(mul(r,1.23-.25*zoom),mul(f,-3.85+1.52*zoom)),[0,.34,0]);
 let l=hypot(...offset),v=unit(offset),k=solid(pivot,v,l+.22)-.22;
 for(let j=1;j<=7;j++){
  const dz=pivot[2]+v[2]*k*j/7;
  if(abs(pivot[0]+v[0]*k*j/7-bend(dz))>span(dz)-.01){k*=max(.05,(j-.94)/7);break}
 }
 if(v[2])k=min(k,(Math.sign(v[2])*40.65-pivot[2])/v[2]);
 k=max(.08,k);
 return {o:add(pivot,mul(v,k)),f,r,u,k,tan:.635-.208*zoom+.07*(a.rush||0)};
}
function enemyVisible(a,b){
 if(hiddenFrom(a,b))return false;
 let eye=pos(a,a.hero?1.42-low(a):a.tower?4.7:.85),p=pos(b,b.hero?1.03-low(b)*.64:b.tower?3.5:.75),v=sub(p,eye),n=hypot(...v);
 if(a.tower)eye=add(eye,mul(unit(v),min(1.7,n*.35)));
 let delta=sub(p,eye);
 return solid(eye,unit(delta),hypot(...delta),a.tower?a.t:b.tower?b.t:-1)>=hypot(...delta)-.01;
}
function trace(g,a,yaw,pitch,width=0,range=43,zoom=0,ally=false){
 let c=cameraFor(a,yaw,pitch,zoom),lim=solid(c.o,c.f,range+c.k),hit=null;
 for(let b of [...g.h,...g.c,...g.b]){
  if(hiddenFrom(a,b)||b.summon==='grave'||(b.t===a.t)!==ally||b===a||b.hp<=0||ally&&b.tower)continue;
  let t=1e4;
  if(b.tower)t=slab(c.o,c.f,boxes[blocks.length+b.t],t);
  else {
   const rad=(b.hero?(b.type?.51:.68):.52)+width;
   for(let h of b.hero?[.44,1.10-low(b)*.61,1.65-low(b)]:[.5,.9]){
    let v=sub(pos(b,h),c.o),l=dot(v,c.f),q=dot(v,v)-l*l;
    if(l>0&&q<rad*rad)t=min(t,l-sqrt(max(0,rad*rad-q)));
   }
  }
  if(t<=lim+.002&&t>0&&dist(a,b)<range+(b.tower?2:1)){lim=t;hit=b}
 }
 let p=add(c.o,mul(c.f,lim)),v=sub(p,pos(a,1.52-low(a)));
 let wall=solid(pos(a,1.52-low(a)),unit(v),hypot(...v),hit&&hit.tower?hit.t:-1);
 if(wall<hypot(...v)-.08){hit=null;p=add(pos(a,1.52-low(a)),mul(unit(v),wall))}
 return {hit,p,head:!!(hit&&hit.hero&&p[1]-hit.y>1.54-low(hit))};
}
function steer(a,dx,dz,dt){
 let rad=a.type?.42:.51;
 let z=clamp(a.z+dz*dt,-39.4,39.4),edge=span(z)-rad;
 let x=clamp(a.x+dx*dt,bend(z)-edge,bend(z)+edge);
 let floor=0;
 for(let b of boxes){
  if(x<b[0]-rad||x>b[3]+rad||z<b[2]-rad||z>b[5]+rad)continue;
  if(a.y>=b[4]-.03){floor=max(floor,b[4]);continue}
  if(a.x<=b[0]-rad+.001)x=b[0]-rad;
  else if(a.x>=b[3]+rad-.001)x=b[3]+rad;
  else if(a.z<=b[2]-rad+.001)z=b[2]-rad;
  else z=b[5]+rad;
 }
 let edgeX=span(z)-rad;
 x=clamp(x,bend(z)-edgeX,bend(z)+edgeX);
 a.walk=hypot(x-a.x,z-a.z)/dt;a.step+=a.walk*dt*1.52;a.x=x;a.z=z;
 a.vy-=22*dt;a.y+=a.vy*dt;
 if(a.y<=floor){a.y=floor;a.vy=0;a.ground=true}else a.ground=false;
}
function spawn(t,type){
 const data=HEROES[type];
 return {t,type,id:t,x:bend(-sign(t)*29)-3.72*sign(t),z:-sign(t)*29,y:0,yaw:.106+(t?PI:0),pitch:-.09,hero:1,...motionStart(),hp:data.hp,max:data.hp,ammo:data.mag,...progress(),cd:[0,0,0,0],stock:[1,1,1,1],gate:[0,0,0,0],wind:0,guard:0,guardNext:0,dazed:0,swing:null,flinch:0,strikeNext:0,guardWon:false,fire:0,reload:0,dash:0,vx:0,vz:0,vy:0,ground:true,walk:0,step:0,burn:0,dot:0,shield:3.2,stun:0,dead:0,safe:0,kills:0,cs:0,deaths:0}
}
const SIDES=['Бирюзовый причал','Алый причал'],FLAG=['#64e8dc','#ff8d69'];
const record6=()=>({duel:0,siege:0,received:0,parries:0,shots:0,hits:0,streak:0,longest:0,recap:[]});
function noteDamage(g,a,b,n,kind){
 const s=g.book[a.t];
 if(a.hero&&b.hero)s.duel+=n;
 if(a.hero&&b.tower)s.siege+=n;
 if(!b.hero)return;
 g.book[b.t].received+=n;
 const bucket=kind==='sentry'?4:kind==='pellet'?3:kind==='fist'?1:kind==='shot'||kind==='bounce'?0:2;
 if(!b.recentHits)b.recentHits=[];
 const hits=b.recentHits;
 while(hits.length&&hits[0][0]<g.tick-720)hits.shift();
 hits.push([g.tick,bucket,n]);
 if(b.hp<=0){
  let totals=[0,0,0,0,0];
  for(let [,i,d] of hits)totals[i]+=d;
  g.book[b.t].recap=totals.map(Math.round);
  g.book[b.t].streak=0;s.longest=max(s.longest,++s.streak)
 }
}

function startGame(type=0,other=type^1){
 let g={tick:0,wave:0,win:-1,book:[record6(),record6()],id:10,h:[spawn(0,type),spawn(1,other)],b:[0,1].map(t=>({x:0,y:0,z:-sign(t)*BASE,t,id:2+t,tower:1,nextShot:0,lastShot:-200,lock:null,bolt:null,hp:2170,max:2170,fire:0,yaw:PI*t})),c:[],rounds:[],orbs:[],bombs:[],hands:[],needles:[],zones:[],fx:[]};
 wave(g);return g;
}
function wave(g){
 g.wave++;
 for(let t=0;t<2;t++)for(let i=0;i<4;i++){
  let x=[-2.7,2.7,-1,1][i]*sign(t),tank=i<2,fortify=tank?min(135,max(0,g.wave-6)*19):0;
  let z=(-BASE+6.05-(tank?0:1.95))*sign(t);g.c.push({t,x:x+bend(z),z,id:g.id++,y:0,yaw:PI*t,step:0,walk:0,tank,hp:tank?205+fortify:150,max:tank?205+fortify:150,fire:.4,burn:0,dot:0,stun:0,lane:x});
 }
 g.fx.push(['wave',g.wave])
}
const protectedBase=(g,b)=>!g.c.some(m=>!m.summon&&m.hp>0&&m.t!==b.t&&dist(m,b)<TOWER_RANGE+1);
const allUnits=g=>[...g.h,...g.c], enemies=(g,a)=>allUnits(g).filter(b=>b.t!==a.t&&b.hp>0&&!b.shield);
function heal(a,n){if(a.hp>0)a.hp=min(a.max,a.hp+n*(a.coat>0&&a.anti?.67:1))}
function debuff(a,k,d){a[k]=max(a[k]||0,d*(a.boost>0?.75:1))}
function react(g,b,a,amount,kind){
 const heading=atan2(b.x-a.x,b.z-a.z),p=pos(b,b.hero?1.27-low(b):.814);
 const force=clamp(amount/85,.122,1.63);
 if(!b.tower){
  b.flare=g.tick+5;b.impactYaw=heading;
  b.flinch=max(b.flinch||0,g.tick+min(15,4+Math.floor(force*10)));
  if(b.hero&&['mine','blast','sentry'].includes(kind)&&!blocking(b,g.tick)){
   b.vx+=sin(heading)*force*3.55;b.vz+=cos(heading)*force*3.55
  }
  if(!b.hero&&!b.launch&&kind!=='burn'&&kind!=='trail')b.shove=min(3.9,(b.shove||0)+force*3.6);
  if(!b.hp&&!b.hero)g.fx.push(['scrap',p,b.t,heading,b.tank]);
  else if(kind!=='burn'&&kind!=='trail')g.fx.push(['sparkHit',p,b.t,heading,force,b.id])
 }
}
function creepShot(g,m,b){
 const muzzle=add(add(pos(m,.715),mul(aimDir(m.yaw,0),.63)),mul(right(m.yaw),m.id%2?.338:-.338));
 const target=pos(b,b.tower?2.45:b.hero?1.13-low(b)*.6:.764);
 const v=unit(sub(target,muzzle));
 m.kick=g.tick+12;g.fx.push(['pop',muzzle,m.t,m.yaw,m.tank]);
 g.rounds.push({p:muzzle,d:v,t:m.t,id:m.id,tank:m.tank,dmg:m.tank?26:31,life:27})
}
function moveRounds(g){
 const crowd=allUnits(g);
 g.rounds=g.rounds.filter(r=>{
  let d=r.tank?.619:.728,limit=solid(r.p,r.d,d,1-r.t),victim=null;
  for(let b of crowd){
   if(b.summon==='grave'||b.summon==='skull'||b.t===r.t||!b.hp||b.shield)continue;
   const h=b.hero?1.01-low(b)*.69:.767;
   let q=sub(pos(b,h),r.p),travel=clamp(dot(q,r.d),0,limit);
   if(hypot(...sub(q,mul(r.d,travel)))<(b.hero?.735:.482)){victim=b;limit=travel}
  }
  const tower=g.b[1-r.t],hit=slab(r.p,r.d,boxes[blocks.length+tower.t],d+.001);
  if(hit<=limit){limit=hit;victim=tower}
  r.p=add(r.p,mul(r.d,limit));
  if(victim){
   const source={id:r.id,t:r.t,x:r.p[0]-r.d[0]*2,z:r.p[2]-r.d[2]*2};
   hurt(g,victim,victim.hero?(r.tank?15:12):r.dmg,source,'pellet')
  }
  if(victim||limit<d||--r.life===0){
   if(!victim||victim.tower)g.fx.push(['chip',r.p,r.t,atan2(r.d[0],r.d[2])]);
   return false
  }
  return true
 })
}

const hiddenFrom=(a,b)=>a.t!==b.t&&b.cloak>0&&dist(a,b)>6;
function reveal(g,a){
 if(a.cloak>0){a.cloak=0;if(a.ranks[1]===3)a.encore=g.tick+240}
}
function focus(g,a,b,n){
 if(a.ranks[2]<0||!b.hp)return;
 const r=a.ranks[2];
 b.focus=min((b.focusUntil>g.tick?b.focus:0)+n,b.tower?18:r>=2?80:40);
 b.focusUntil=g.tick+(r>=2?660:360);
 b.marks=(b.marks||0)+n;
 if(!b.tower&&b.marks>=20&&r>=1){b.marks%=20;debuff(b,'slow',.8);hurt(g,b,42,a,'focus');g.fx.push(['rite',pos(b,1),a.t,2])}
}
function drain(g,a,b){
 if(b.tower||!b.hp||a.ranks[2]<0)return;
 const n=min(8,(b.taxEnd>g.tick?b.tax:0)+1);
 b.tax=n;b.taxEnd=g.tick+300;
 a.credit=min(8,(a.creditEnd>g.tick?a.credit:0)+1);a.creditEnd=g.tick+300;
}
function itemDamage(g,a,b,d,kind){
 const gun=kind==='shot'||kind==='fist'||kind==='bounce',bullet=kind==='shot'||kind==='pellet'||kind==='bounce',weapon=gun||bullet;
 const n=g.tick;
 if(b.hero){
  if(owns(b,15))d*=1.16;
  if(weapon&&owns(b,4))d*=.72;
  if(bullet&&owns(b,7)){
   b.plates=((b.plates||0)+1)%5;
   if(!b.plates){g.fx.push(['clank',pos(b,1.3),b.t]);return 0}
   d*=.8
  }
  if(bullet&&b.dance>0){
   b.dodges=((b.dodges||0)+1)%(b.ranks[3]===3?2:4);
   if(!b.dodges)return 0
  }
  if(!weapon&&owns(b,5))d*=.7;
  if(!weapon&&b.creditEnd>n)d*=1-b.credit*.01;
 }
 if(!weapon&&b.taxEnd>n)d*=1+b.tax*.01;
 if(!a.hero)return d;
 if(a.creditEnd>n)d*=1+a.credit*(gun?(a.ranks[2]>=2?.02:.01):a.ranks[2]>=1?.01:0);
 if(a.taxEnd>n)d*=1-a.tax*(gun?(g.h[1-a.t].ranks[2]>=2?.02:.01):g.h[1-a.t].ranks[2]>=1?.01:0);
 if(gun){
  if(kind==='shot'){
   const range=dist(a,b);
   if(owns(a,8)&&range<=12)d*=1.22;
   if(owns(a,10)&&range>12)d*=1.26;
   if(owns(a,12)&&range<=9){d*=1.36;debuff(b,'slow',.6)}
   if(b.needleEnd>n)d*=1.12;
   if(a.type===2&&a.ranks[2]>=0&&!b.hero&&!b.tower&&!b.summon)d*=1.26;
   if(a.type===2&&b.focusUntil>n)d+=b.focus*(a.ranks[2]===3?.52:.36)
  }
 }else{
  if(owns(a,17)&&d>=45&&!(a.mysticCD>n)){a.mysticCD=n+360;d+=42;g.fx.push(['rite',pos(b,1),a.t,2])}
  if(b.weakEnd>n)d*=1.18;
  if(owns(a,19))b.weakEnd=n+300;
  if(owns(a,23)){
   let count=b.exposedEnd>n?b.exposed:0;
   d*=1+count*.05;b.exposed=min(count+1,10);b.exposedEnd=n+480
  }
 }
 return d
}
function afterHit(g,a,b,d,kind){
 if(!d)return;
 reveal(g,b);
 if(b.sleep>0&&g.tick>=b.wakeAt){
  b.sleep=0;if(b.nightmare)debuff(b,'slow',1.8)
 }
 if(!a.hero)return;
 const shot=kind==='shot',magic=!shot&&kind!=='bounce'&&kind!=='fist';
 if(!b.tower&&!b.summon){
  let k=(owns(a,6)?.22:0)+(magic&&owns(a,3)?.21:0)+(shot&&owns(a,2)?.19:0);
  if(shot&&a.encore>g.tick)k+=.25;
  if(shot&&a.type===3)k+=.08;
  heal(a,d*min(.65,k))
 }
 if(shot){
  if(owns(a,13)&&!(a.burstNext>g.tick)){a.burstEnd=g.tick+180;a.burstNext=g.tick+480}
  if(owns(a,14)&&!b.tower){
   const others=enemies(g,a).filter(v=>v!==b&&v.summon!=='grave'&&dist(b,v)<9&&enemyVisible(b,v)).sort((x,y)=>dist(b,x)-dist(b,y)).slice(0,2);
   for(let v of others){g.fx.push(['ray',pos(b,1),pos(v,1),a.t,'gold',a.id]);hurt(g,v,d*.48,a,'bounce')}
  }
  if(owns(a,11)&&!(a.shotNext>g.tick)&&b.hp&&!b.tower){a.shotNext=g.tick+300;hurt(g,b,52,a,'magic')}
 }
}
function deathChime(g,b){
 if(b.summon)return;
 for(let a of g.h)if(a.hp&&a.type===3&&a.ranks[0]>=0&&dist(a,b)<16){
  if(a.ranks[0]>=1)heal(a,b.hero?23:16);
  if(a.cd[0]>0)a.cd[0]=max(.001,a.cd[0]-(b.hero?2:4/3))
 }
}
function heroTarget(g,a,i,r){
 let hit=trace(g,a,i.yaw,i.pitch,.18,r,i.zoom?1:0);
 if(!hit.hit&&a.type===3){
  let v=closeTarget(g,a,r,false,.975);
  if(v&&abs(v.y-a.y+1-(1.4+sin(i.pitch)*dist(a,v)))<1.6)hit={hit:v,p:pos(v,1),head:false}
 }
 return hit
}
function summon(g,a,kind,x,z,life){
 const s=kind==='skull',stone=kind==='grave',hp=stone?2:s?33:101;
 let m={id:g.id++,t:a.t,summon:kind,x,y:s?.65:0,z,yaw:a.yaw,hp,max:hp,fire:stone?0:.24,walk:0,step:0,burn:0,dot:0,stun:0,lane:0,vy:0,end:g.tick+life*60,born:g.tick};
 g.c.push(m);return m
}
function graveAim(g,a,i){
 let {hit,p}=trace(g,a,i.yaw,i.pitch,.05,16,i.zoom?1:0);
 let len=clamp(hit?dist(a,hit):hypot(p[0]-a.x,p[2]-a.z),1.3,15);
 const v=unit([(hit?hit.x:p[0])-a.x,0,(hit?hit.z:p[2])-a.z]);
 len=min(len,max(0,solid(pos(a,.58),v,len+.7)-.73));
 let z=clamp(a.z+v[2]*len,-38.5,38.5),x=clamp(a.x+v[0]*len,bend(z)-span(z)+.7,bend(z)+span(z)-.7);
 return {x,z,y:0}
}
function otherCast(g,a,i,keys){
 const n=g.tick,r=a.ranks,t=a.t;
 if(a.dance>0){
  if(keys[3]&&a.dance<3.23){a.dance=0;return true}
  if(n>=a.nextNote){
   a.nextNote=n+(r[3]>=2?4:5);
   const v=aimDir(a.yaw,0);
   let targets=enemies(g,a).filter(b=>b.summon!=='grave'&&dist(a,b)<16&&enemyVisible(a,b)&&(dist(a,b)<1||dot(v,unit([b.x-a.x,0,b.z-a.z]))>.843));
   targets.sort((b,c)=>(b.hero?-20:0)+dist(a,b)-(c.hero?-20:0)-dist(a,c));
   let b=targets[0];
   if(b){
    a.fire=.067;a.noteHand=!a.noteHand;fireLine(g,a,pos(b,b.hero?1.16:.76),'silk');
    if(hurt(g,b,r[3]>=1?16:12,a))focus(g,a,b,1)
   }
  }
  return true
 }
 for(let j of [0,1,3]){
  if(!keys[j]||!ready(a,j))continue;
  spend(a,j);a.castAt=n;a.casting=j;
  if(a.type===2){
   if(!j){
    const {hit,p}=heroTarget(g,a,i,28),o=pos(a,1.49-low(a));
    g.needles.push({t,o,p,at:n,end:n+max(3,Math.ceil(hypot(...sub(p,o))*1.12)),id:hit?.id});
    g.fx.push(['rite',o,t,0])
   }else if(j===1){
    a.cloak=6;if(r[1]===3)a.root=a.slow=0;
    g.fx.push(['rite',pos(a,1),t,1])
   }else{
    reveal(g,a);a.dance=3.5;a.nextNote=n;a.dodges=0;g.fx.push(['rite',pos(a,1),t,3])
   }
  }else{
   const p=graveAim(g,a,i);
   if(!j){
    const total=r[0]===3?6:4;
    for(let k=0;k<total;k++){
     const m=summon(g,a,'skull',a.x,a.z,r[0]===3?14:10);
     m.phi=k*PI*2/total;m.dest=p;m.fire=.22+k*.073
    }
   }else if(j===1){
    const y=a.yaw+(i.ally?0:PI/2);
    g.hands.push({...p,t,dx:sin(y),dz:cos(y),r:r[1]>=2?5.5:3.5,at:n,end:n+(r[1]>=1?480:300),caught:[]});
    summon(g,a,'ghoul',p.x,p.z,14);
    if(r[1]===3)summon(g,a,'ghoul',p.x+.54,p.z,14)
   }else summon(g,a,'grave',p.x,p.z,r[3]>=2?24:16);
   g.fx.push(['rite',pos(p,.45),t,j+4])
  }
 }
 return a.dance>0
}
function witchcraft(g){
 const n=g.tick;
 for(let a of g.h){
  if(!a.hp)continue;
  if(owns(a,21)&&!(a.pulseNext>n)){
   let crowd=enemies(g,a).filter(b=>dist(a,b)<7&&enemyVisible(a,b)&&b.summon!=='grave');
   if(crowd.length){
    a.pulseNext=n+168;g.fx.push(['rite',pos(a,.15),a.t,6]);
    for(let b of crowd)hurt(g,b,42,a,'pulse')
   }
  }
 }
 g.needles=g.needles.filter(d=>{
  if(d.end>n)return true;
  const a=g.h[d.t],b=allUnits(g).find(m=>m.id===d.id),r=a.ranks[0];
  if(b&&b.hp&&dist(b,{x:d.p[0],z:d.p[2]})<1.82&&abs(b.y+1-d.p[1])<1.45&&hurt(g,b,49,a,'needle')){
   if(r>=1)b.needleEnd=n+360;
   if(r>=2)focus(g,a,b,12);
   b.sleep=r>=2?3.6:2.6;b.wakeAt=n+15;b.nightmare=r===3;
   g.fx.push(['rite',pos(b,1.35),d.t,2])
  }
  return false
 });
 g.hands=g.hands.filter(w=>{
  if(w.end<=n)return false;
  const a=g.h[w.t];
  for(let b of enemies(g,a)){
   let u=clamp((b.x-w.x)*w.dx+(b.z-w.z)*w.dz,-w.r,w.r);
   if(!w.caught.includes(b.id)&&b.y<1.88&&hypot(w.x+w.dx*u-b.x,w.z+w.dz*u-b.z)<1.17&&enemyVisible(w,b)){
    w.caught.push(b.id);debuff(b,'root',a.ranks[1]===3?1.8:1.15);
    hurt(g,b,a.ranks[1]>=2?95:50,a,'hands')
   }
  }return true
 })
}
function summonStep(g,m){
 const a=g.h[m.t],n=g.tick,skull=m.summon==='skull';
 if(n>=m.end){m.hp=0;g.fx.push(['rite',pos(m,.74),m.t,5]);return}
 if(m.stun>0||m.sleep>0||m.pull||m.launch)return;
 if(m.summon==='grave'){
  if(!m.raised||n>=m.raised+240){m.raised=n;summon(g,a,'ghoul',m.x,m.z,16)}
  return
 }
 const targets=enemies(g,m).filter(v=>v.summon!=='grave'&&dist(v,m)<(skull?13:10)&&enemyVisible(m,v));
 const score=b=>dist(m,b)-(b.id===a.link&&a.linkEnd>n?25:b.hero?4:0);
 let b=targets.sort((x,y)=>score(x)-score(y))[0];
 if(!b&&!skull&&dist(m,g.b[1-m.t])<6)b=g.b[1-m.t];
 if(skull&&n-m.born<28&&dist(m,m.dest)>1.4)b=null;
 let v=b||(skull?(n-m.born<28?m.dest:a):{x:bend(m.z+2),z:sign(m.t)*33});
 let angle=(m.phi||0)+n*.035;
 let dx=v.x-m.x+(skull?sin(angle)*(b?1.4:1.9):0),dz=v.z-m.z+(skull?cos(angle)*(b?1.4:1.9):0);
 let len=hypot(dx,dz),pace=skull?max(3,min(24,len*5)):5.3*(a.ranks[3]>=1?1.35:1);
 if(b&&!skull&&dist(m,b)<(b.tower?3.35:1.75))pace=0;
 m.yaw=atan2(b?b.x-m.x:dx,b?b.z-m.z:dz);
 const k=m.root>0?0:min(pace/max(.001,len),60)*(m.slow>0?.68:1);
 if(skull){m.x+=dx*k*TICK;m.z+=dz*k*TICK;m.y=.78+.22*sin(n*.077+m.phi)}
 else{steer(m,dx*k,dz*k,TICK);if(m.ground&&m.walk<.35&&pace>0&&!m.root)m.vy=8.5}
 m.fire=max(0,m.fire-TICK);
 if(!b||m.fire||dist(m,b)>(skull?3.5:b.tower?3.55:1.88)||!enemyVisible(m,b))return;
 m.fire=skull?1.12:1.04;m.kick=n+16;
 if(skull){
  g.fx.push(['ray',pos(m,.72),pos(b,.96),a.t,'ghast',m.id]);
  hurt(g,b,8,a,'skull');if(a.ranks[0]>=2)debuff(b,'slow',.39)
 }else if(b.hero||b.tower){
  g.fx.push(['rite',pos(m,.6),a.t,7]);m.hp=0;
  for(let v of [...enemies(g,a),g.b[1-m.t]])if(dist(m,v)<3.65&&enemyVisible(m,v)){
   hurt(g,v,v.tower?46:(a.ranks[3]===3?122:67),a,'ghoul');debuff(v,'slow',1.45)
  }
 }else hurt(g,b,34,a,'ghoul');
 if(a.ranks[2]===3)drain(g,a,b);
}

function hurt(g,b,amount,a,kind='shot'){
 if(!b||b.t===a.t||b.hp<=0||b.shield>0||g.win!==-1)return 0;
 if(b.summon==='grave'){
  if(kind!=='fist'||amount<110)return 0;
  b.hp--;g.fx.push(['rite',pos(b,.85),b.t,7]);return 1
 }
 const physical=kind==='shot'||kind==='fist'||kind==='bounce';
 amount=itemDamage(g,a,b,amount,kind);if(!amount)return 0;
 if(b.tower){
  // The siege bonus is exclusive to creeps, starting with wave seven.
  const siege=1+min(1.7,max(0,g.wave-6)*.23);
  amount*=a.hero?(protectedBase(g,b)?.12:.85):1.28*siege
 }
 if(a.bot&&kind!=='bounce')amount*=.76;
 if(a.hero&&kind!=='bounce'){
  amount*=1+(physical?bulletGain(a):spellGain(a));
  if(!physical&&a.burn>0&&a.weakened)amount*=.65;
  if(kind==='shot'&&b.mark>0)amount*=1.2;
  if(b.coat>0)amount*=b.anti?1.33:1.16;
 }
 let points=min(b.hp,amount);
 b.hp-=points;noteDamage(g,a,b,points,kind);b.safe=2.9;react(g,b,a,points,kind);
 let killingBlow=b.hp<=0;afterHit(g,a,b,points,kind);
 if(a.hero&&a.type===1&&b.coat>0&&a.ranks[0]>=2)heal(a,points*.2);
 if(a.hero||b.hero)g.fx.push(['hit',b.id,a.t,Math.round(points),pos(b,b.tower?4:b.hero?2.16:1.36),!!a.hero]);
 if(!killingBlow)return points;deathChime(g,b);
 g.fx.push(['boom',pos(b,b.tower?3:1),b.t,b.tower?6:b.hero?2.1:1]);
 if(b.tower){g.win=a.t;return points}
 if(b.hero){
  b.swing=null;b.guard=0;b.dazed=0;b.linkEnd=b.cloak=b.dance=b.sleep=b.root=0;endMotion(b);b.dead=reviveDelay(b);b.deaths++;g.h[a.t].kills++;g.fx.push(['ko',b.t]);
  b.beam=null;b.hook=null;b.fuse=0;b.run=0;b.launch=b.pull=null;b.burn=0;b.stun=0;
 }else if(!b.summon)soulDrop(g,b,a,kind==='fist');
 return points
}
function fireLine(g,a,p,mode){
 const o=add(pos(a,a.hero?1.46-low(a):a.tower?4.85:.94),mul(right(a.yaw),a.hero?.66:0));
 if(mode==='ghast'){
  const muzzle=add(add(pos(a,1.885-low(a)),mul(right(a.yaw),.42)),mul(aimDir(a.yaw,0),.7));
  g.fx.push(['ray',muzzle,p,a.t,mode,a.id])
 }else if(mode==='silk'){
  const muzzle=add(add(pos(a,1.512-low(a)),mul(right(a.yaw),(a.dance?a.noteHand:a.ammo%2)?.427:-.427)),mul(aimDir(a.yaw,0),1.24));
  g.fx.push(['ray',muzzle,p,a.t,mode,a.id])
 }else if(mode==='gun'||mode==='fire'){
  let muzzle=add(pos(a,(a.type?1.35:1.324)-low(a)),mul(right(a.yaw),a.type?.456:.831));
  const barrel=unit(sub(p,muzzle));
  g.fx.push(['ray',add(muzzle,mul(barrel,min(a.type?.99:1.28,hypot(...sub(p,muzzle))*.82))),p,a.t,mode,a.id])
 }else g.fx.push(['ray',o,p,a.t,mode,a.id]);
}
function heat(g,a,b,head=false,skill=false){
 if(!b||b.tower||b.hp<=0||b.shield||a.ranks[2]<0||b.t===a.t)return;
 let full=a.ranks[2]===3?6:3;
 if(b.burn>0){b.burn=skill?full:min(full,b.burn+(head?1:.5));return}
 if(skill)return;
 b.heat=min(1,(b.heat||0)+(head?.29:.155));b.keep=1.6;
 if(b.heat>=1){
  b.heat=0;b.burn=full;b.weakened=a.ranks[2]>=2;b.dot=0;b.source=a.t;
  g.fx.push(['ignite',pos(b,1),a.t]);
 }
}
function ready(a,n){return a.ranks[n]>=0&&a.stock[n]>0&&a.gate[n]<=0}
function spend(a,n){
 a.stock[n]--;a.shield=0;
 if(a.cd[n]<=0)a.cd[n]=cooldown(a,n);
 a.gate[n]=n===0&&a.type?1.1:.48;
}
function closeTarget(g,a,r,ally=false,arc=.45){
 let look=aimDir(a.yaw,0),d=999,best=null;
 for(let b of allUnits(g)){
  if((a.t===b.t)!==ally||b.summon==='grave'||b===a||b.hp<=0||b.shield>0||!enemyVisible(a,b))continue;
  const delta=sub(pos(b),pos(a)),l=hypot(...delta),angle=dot(look,unit(delta));
  if(l>r||l>1.55&&angle<arc)continue;
  let score=l-angle*3-(b.hero?2:0);
  if(score<d){best=b;d=score}
 }
 return best
}
function shock(g,a,p,r,damage,kind,group=null){
 g.fx.push(['burst',p,a.t,r,kind]);
 let leech=0;
 for(let v of enemies(g,a)){
  const delta=sub(pos(v,1),p),l=hypot(...delta);
  if(l>r+.28||solid(p,unit(delta),l)<l-.12)continue;
  if(kind==='punch'&&v.lastPunch===group){debuff(v,'suppressed',5);continue}
  let points=hurt(g,v,damage,a,kind);
  if(kind==='blast'){
   debuff(v,'stun',a.ranks[3]===3?2.15:1.25);heat(g,a,v,false,true);leech+=points;
  }else if(kind==='punch'){debuff(v,'suppressed',5)}
  else if(kind==='mine'&&v.hero&&points>0){
   a.bonus+=a.bhits++>=60?.005:.01;
   if(!v.hp)a.bonus+=a.bkills++>=7?.0125:.025;
  }
 }
 if(kind==='blast'&&a.ranks[3]>=2)heal(a,leech)
}
function upper(g,a,ally){
 const facing=aimDir(a.yaw,0);
 const targets=allUnits(g).filter(b=>{
  if(b.summon==='grave'||b===a||b.hp<=0||b.shield||b.t===a.t&&b.hero||ally&&a.t!==b.t||!enemyVisible(a,b))return false;
  let v=sub(pos(b),pos(a)),d=hypot(...v);
  return d<2.2||(d<4.8&&dot(unit(v),facing)>.25);
 });
 if(!targets.length){if(!a.bot)g.fx.push(['miss',a.t,0]);return}
 const group=g.id++;

 spend(a,0);a.punch=.47;
 if(targets.some(b=>b.t!==a.t&&counter(g,a,b)))return;
 g.fx.push(['punch',pos(a,1),a.t,a.yaw]);
 for(let b of targets){
 b.pull=null;b.lastPunch=group;
 if(b.t!==a.t){
  hurt(g,b,52,a,'fist');
  if(b.hero){
   if(a.ranks[0]>=2)a.powerTime=9;
   if(a.ranks[0]===3){a.cd[2]=0;a.gate[2]=0;a.stock[2]=1;heal(a,(a.max-a.hp)*.18)}
  }
 }
 if(!b.hp)continue;
 b.launch={group,t:a.t,vx:sin(a.yaw)*12.8,vz:cos(a.yaw)*12.8};
 b.vy=9.6;b.ground=false;b.run=0;b.vx=b.vz=0;
 }
}
function mine(g,a,b){
 spend(a,1);a.plant=.34;
 if(a.ranks[1]===3)a.boost=6;
 g.bombs.push({id:b.id,t:a.t,p:pos(b,b.hero?1.66:1.18),d:3.5,own:b===a,strength:(115+(a.ranks[1]>=2?85:0))*(1+a.bonus)});
 g.fx.push(['plant',pos(b,1.4),a.t]);
}
function castHook(g,a,i){
 spend(a,2);
 let r=a.ranks[2]>=2?60:30,aim=trace(g,a,a.yaw,a.pitch,.32,r,i.zoom?1:0,!!i.ally);
 let origin=add(pos(a,1.39),mul(right(a.yaw),-.74));
 let goal=aim.hit&&!aim.hit.tower?pos(aim.hit,aim.hit.hero?1.1:.79):aim.p;
 let v=sub(goal,origin),dir=unit(v);
 a.hook={p:origin,dir,left:min(r,hypot(...v)+.42),returning:false,ally:!!i.ally};
 g.fx.push(['hook',origin,a.t])
}
function hookStep(g,a){
 let h=a.hook;
 if(!h)return;
 if(h.returning){
  let b=allUnits(g).find(v=>v.id===h.id&&v.hp>0);
  if(b&&b.pull&&b.pull.t===a.t){h.p=pos(b,b.hero?1.19:.76);return}
  let v=sub(pos(a,1.42),h.p);
  if(hypot(...v)<1.32||b){a.hook=null;return}
  h.p=add(h.p,mul(unit(v),1.25));return
 }
 let step=min(h.left,48*TICK),stop=solid(h.p,h.dir,step),victim=null,first=stop+1;
 for(let b of allUnits(g)){
  if(b.summon==='grave'||b===a||b.hp<=0||b.shield>0||(b.t===a.t)!==h.ally)continue;
  let v=sub(pos(b,b.hero?1.1:.79),h.p),l=clamp(dot(v,h.dir),0,stop);
  if(hypot(...sub(v,mul(h.dir,l)))<(b.hero?1.01:.74)&&l<first&&enemyVisible(a,b)){victim=b;first=l}
 }
 h.p=add(h.p,mul(h.dir,stop));h.left-=step;
 if(victim){
  h.returning=true;h.id=victim.id;
  victim.pull={t:a.t,d:.84};victim.launch=null;victim.run=0;victim.vx=victim.vz=0;
  if(victim.t!==a.t){
   hurt(g,victim,47,a,'fist');
   if(a.ranks[2]>=1)debuff(victim,'mark',6)
  }
  g.fx.push(['clank',pos(victim,1),a.t])
 }else if(h.left<.01||stop<step-.002)h.returning=true
}
function forced(g,b){
 if(b.pull){
  const a=g.h[b.pull.t],d=dist(a,b),l=min(max(d-2.15,0),51*TICK),v=unit([a.x-b.x,0,a.z-b.z]);
  b.vy=0;steer(b,v[0]*l/TICK,v[2]*l/TICK,TICK);
  b.pull.d-=TICK;
  if(!a.hp||d<2.32||b.pull.d<=0||!a.hook){
   b.pull=null;b.vy=0;debuff(b,'stun',.27);
   if(a.mineNext>0&&ready(a,1)&&b.hp>0&&dist(a,b)<=6.4){mine(g,a,b);a.mineNext=0}
  }
  return true
 }
 if(b.launch){
  const l=b.launch;
  steer(b,l.vx,l.vz,TICK);
  if(b.ground){b.launch=null;shock(g,g.h[l.t],pos(b,1.04),7.8,96,'punch',l.group)}
  return true
 }
 return false
}
function beamTick(g,a){
 const beam=a.beam;
 beam.d-=TICK;
 let start=add(pos(a,1.59-low(a)),mul(right(a.yaw),.66)),c=cameraFor(a,a.yaw,a.pitch,beam.zoom||0),dir=c.f;
 let stop=solid(c.o,dir,64),end=add(c.o,mul(dir,stop));
 let bdir=unit(sub(end,start)),lim=solid(start,bdir,min(60,hypot(...sub(end,start))));
 beam.p=add(start,mul(bdir,lim));
 if(beam.d<=0){a.beam=null;return}
 if(beam.d>5)return;
 if(!beam.live){beam.live=true;g.fx.push(['beam',start,a.t])}
 beam.next-=TICK;if(beam.next>0)return;beam.next=.1;
 let rate=a.ranks[3]>=2?242:157;
 for(let b of [...enemies(g,a),g.b[1-a.t]]){
  let q=pos(b,b.tower?clamp(beam.p[1],.2,6):1),v=sub(q,start),p=dot(v,bdir);
  let ray=p>0&&p<=lim+(b.tower?2.5:1)&&hypot(...sub(v,mul(bdir,p)))<(b.tower?2.2:1.25);
  let splash=hypot(...sub(beam.p,q))<3.65;
  if((!ray&&!splash)||!enemyVisible(a,b))continue;
  let dealt=hurt(g,b,rate*(ray?.1:.065),a,'beam');debuff(b,'slow',.34);
  if(!b.tower&&a.ranks[3]===3)heal(a,dealt*(b.hero?.65:.2))
 }
}
function napalm(g,a){
 spend(a,0);a.spray=.44;
 let d=aimDir(a.yaw,a.pitch),o=pos(a,1.53);
 g.fx.push(['oil',o,a.t,d]);
 for(let b of enemies(g,a)){
  let v=sub(pos(b,1),o),l=hypot(...v);
  if(l>19||dot(unit(v),d)<.89&&l>2.65||!enemyVisible(a,b))continue;
  hurt(g,b,59,a,'oil');debuff(b,'coat',8);debuff(b,'slow',4);b.anti=a.ranks[0]===3;heat(g,a,b,false,true);
 }
}
// Fixed 60 Hz combat clock. The end of each timing window is exclusive.
const BLOCK=30,WHIFF=300,RIPOSTE=120,CHARGE=20,SPRING=13;
const blocking=(a,tick)=>a.hp>0&&a.guard>tick;
const dizzy=(a,tick)=>a.hp>0&&a.dazed>tick;
function falloff(a,d){
 const scale=!a.type&&a.powerTime>0?2:1;
 const start=(a.type?14:11)*scale, end=(a.type?34:32)*scale;
 return mix(1,.14,clamp((d-start)/(end-start),0,1))
}
function defend(g,a,i){
 if(!a.hp)return;
 if(i.guard&&!a.roll&&!a.air&&!a.climb&&g.tick>=a.guardNext&&!a.stun&&!dizzy(a,g.tick)&&!a.pull&&!a.launch&&!a.beam&&!a.run&&!a.swing){
  a.guard=g.tick+BLOCK;a.guardNext=a.guard+WHIFF;a.guardWon=false;a.wind=0;a.shield=0;
  g.fx.push(['guard',pos(a,1.35),a.t]);
 }
}
function counter(g,a,b){
 if(!b.hero||!blocking(b,g.tick))return false;
 g.book[b.t].parries++;b.guardWon=true;b.guardNext=b.guard;
 a.dazed=g.tick+RIPOSTE;
 a.swing=null;a.wind=0;a.fire=0;a.run=0;a.beam=null;a.vx=a.vz=0;a.punch=0;endMotion(a);
 g.fx.push(['counter',mul(add(pos(a,1.48),pos(b,1.48)),.5),b.t,a.t]);
 return true
}
function startMelee(g,a,i){
 if(!a.swing&&i.melee&&g.tick>=a.strikeNext&&!a.beam&&!a.run&&!blocking(a,g.tick)){
  a.swing={phase:'wind',start:g.tick,heavy:false,at:g.tick,yaw:i.yaw};
  a.wind=0;a.shield=0;a.reload=0;
  if(!a.ammo)a.reload=HEROES[a.type].reload;
  g.fx.push(['windup',pos(a,1.42),a.t])
 }
 const s=a.swing;
 if(!s)return;
 if(s.phase==='wind'){
  s.yaw=i.yaw;
  const age=g.tick-s.start;
  if(age>=CHARGE){
   s.phase='fly';s.heavy=true;s.at=g.tick;
   a.vy=a.ground?4.7:max(a.vy,1.2);a.ground=false;a.vx=a.vz=0;
   g.fx.push(['spring',pos(a,1.18),a.t,s.yaw]);
  }else if(!i.hold){
   s.phase='jab';s.at=g.tick;
  }
 }
 if(s.phase==='recover'&&g.tick-s.at>=(s.heavy?19:11))a.swing=null;
}
function fistTargets(g,a,s){
 let forward=aimDir(s.yaw,0);
 const maxD=s.heavy?3.46:3.05;
 let hits=[];
 for(let b of [...enemies(g,a),g.b[1-a.t]]){
  let dx=b.x-a.x,dz=b.z-a.z,l=hypot(dx,dz),ahead=dx*forward[0]+dz*forward[2];
  const depth=l-(b.tower?1.57:0),dotF=ahead/(l||1);
  if(depth>maxD||(!b.tower&&abs(a.y-b.y)>1.94)||!enemyVisible(a,b))continue;
  if(l>1.1&&dotF<(s.heavy?.46:.34))continue;
  hits.push({b,depth,score:depth-dotF*1.35-(b.hero?2.45:0)})
 }
 return hits.sort((v,w)=>v.score-w.score);
}
function settleMelee(g,a){
 const s=a.swing;
 if(!s||!a.hp||a.sleep>0||a.launch||a.pull||a.stun>0||dizzy(a,g.tick))return;
 let age=g.tick-s.at;
 if(s.phase==='jab'){if(age<4)return}
 else if(s.phase!=='fly'||age<2)return;
 let targets=fistTargets(g,a,s),b=targets[0]?.b;
 if(s.phase==='fly'&&age<SPRING-1&&(!b||targets[0].depth>2.36))return;
 s.phase='recover';s.at=g.tick;a.strikeNext=g.tick+(s.heavy?40:23);
 g.fx.push(['swing',pos(a,1.18),a.t,s.yaw,s.heavy]);
 const near=targets.find(k=>blocking(k.b,g.tick));
 if(near&&counter(g,a,near.b))return;
 const orb=g.orbs.find(o=>o.air&&o.age>.14&&dist(o,a)<3.2&&!o.taken&&enemyVisible(a,o));
 if(orb)claim(g,orb,a.t,false);
 if(!b)return;
 const power=(s.heavy?154:72)*(a.type?.96:1);
 for(let {b:v} of targets){
  if(v!==b&&(!s.heavy||v.tower||v.hero))continue;
  let dmg=hurt(g,v,power*(b===v?1:.64),a,'fist');
  if(!dmg)continue;
  if(v.hero){
   let force=s.heavy?11:3;
   v.vx+=sin(s.yaw)*force;v.vz+=cos(s.yaw)*force;v.flinch=g.tick+(s.heavy?14:8);
  }
  g.fx.push(['impact',pos(v,v.hero?1.36:1.04),a.t,s.heavy,v.id])
 }
}
function botCombat(g,a,b,i,retreat){
 const d=dist(a,b),n=g.tick;
 if(!b.hp||b.shield||d>12||!enemyVisible(a,b)||a.beam||a.run||a.pull||a.launch||dizzy(a,n)||a.stun>0)return;
 const winding=b.swing?.phase==='wind',charging=b.swing?.phase==='fly';
 if((winding||charging)&&d<8.3&&n-b.swing.start>=14&&n>=a.guardNext&&!a.swing&&((b.swing.start*13+17)%11)<6){
  i.guard=true;i.fire=i.q=i.e=i.c=i.f=false;return
 }
 if(blocking(a,n))return;
 if(a.swing){
  i.hold=a.botHeavy&&a.swing.phase==='wind';
  i.yaw=atan2(b.x-a.x,b.z-a.z);i.x=0;i.z=.4;i.fire=false;return
 }
 if(retreat||blocking(b,n)||n<a.strikeNext||n<(a.thinkFist||0))return;
 const close=d<2.94,lunging=d>3.1&&d<7.7;
 if(close||lunging&&n%70<31){
  a.botHeavy=!close||n%7===0;a.thinkFist=n+(close?80:157);
  i.melee=true;i.hold=a.botHeavy;i.yaw=atan2(b.x-a.x,b.z-a.z);
  i.fire=i.q=i.e=i.c=i.f=i.dash=false;i.x=0;i.z=.33;
 }else if(d<10.7&&n%300<85&&dist(a,g.b[1-a.t])>18){
  const y=atan2(b.x-a.x,b.z-a.z)-i.yaw;
  i.x=sin(y);i.z=cos(y)
 }
}
// The sentry commits to its aim point shortly before firing. Its bolt can be dodged.
const LOCK=29,BOLT=13;
function towerStep(g,m,target){
 if(!m.hp)return;
 const tick=g.tick;
 if(m.bolt&&tick>=m.bolt.land){
  let {p,who}=m.bolt;m.bolt=null;
  let victim=allUnits(g).find(u=>u.id===who);
  g.fx.push(['smash',p,m.t]);
  if(victim&&victim.hp>0&&hypot(...sub(pos(victim,victim.hero?1:.76),p))<2.22&&enemyVisible(m,victim))
   hurt(g,victim,victim.hero?114:92,m,'sentry')
 }
 if(!m.lock&&target&&!m.bolt&&tick>=m.nextShot){
  m.lock={who:target.id,at:tick,p:pos(target,target.hero?1:.76)};
  g.fx.push(['lock',pos(m,4.92),m.t,target.id])
 }
 const l=m.lock;
 if(!l)return;
 let age=tick-l.at;
 if(age<LOCK-6){
  let b=allUnits(g).find(v=>v.id===l.who);
  if(!b||!b.hp||b.shield>0||dist(m,b)>TOWER_RANGE+1||!enemyVisible(m,b)){
   m.lock=null;m.nextShot=tick+5;return
  }
  l.p=pos(b,b.hero?1:.76)
 }
 let facing=atan2(l.p[0]-m.x,l.p[2]-m.z),diff=facing-m.yaw;
 m.yaw+=atan2(sin(diff),cos(diff))*.32;
 if(age>=LOCK){
  let o=add(pos(m,4.86),mul(aimDir(m.yaw,0),1.46));
  m.bolt={o,p:l.p,who:l.who,land:tick+BOLT};m.lock=null;m.lastShot=tick;m.nextShot=tick+27;
  g.fx.push(['salvo',o,m.t,l.p])
 }
}

const CELL=270,ROLL=36;
function motionStart(){
 return {energy:3*CELL,crouch:0,sprint:0,runX:0,runZ:0,moveYaw:0,roll:0,air:0,slide:0,slideSpeed:0,burst:0,wallCount:0,wallWait:0,airJump:0,airDash:0,rush:0,land:0,climb:null,skid:0,slideQueue:0,lockSlide:0,diving:0}
}
function endMotion(a){
 a.air=a.roll=a.slide=a.burst=a.skid=a.rush=a.runX=a.runZ=a.slideQueue=a.sprint=0;
 a.climb=null
}
function useCell(g,a,cost){
 if(a.energy<cost*CELL){
  if(g.tick>=(a.noPower||0)){g.fx.push(['empty',pos(a),a.t]);a.noPower=g.tick+30}
  return false
 }
 a.energy-=cost*CELL;return true
}
function wallAt(a){
 let side=Math.sign(a.x-bend(a.z)),gap=span(a.z)-abs(a.x-bend(a.z));
 let result=gap<.98?{x:-side,z:0,gap}:null;
 for(let [x0,,z0,x1,H,z1] of boxes){
  if(a.y>=H-.03)continue;
  let x=clamp(a.x,x0,x1),z=clamp(a.z,z0,z1),d=hypot(a.x-x,a.z-z);
  if(d>.96||d<.01||result&&result.gap<=d)continue;
  result={x:(a.x-x)/d,z:(a.z-z)/d,gap:d,h:H,px:x,pz:z}
 }
 return result
}
function moveHero(g,a,i,dx,dz,speed){
 let n=g.tick,want=!!(i.duck||i.duckTap),active=!a.run&&!a.beam,walk=hypot(dx,dz),ground=a.ground;
 const fx=(kind,power=1)=>g.fx.push([kind,pos(a,.084),a.t,a.moveYaw,power]);
 function launch(vx,vz,vy){
  a.runX=vx;a.runZ=vz;a.vy=vy;a.ground=false;a.roll=a.slide=a.skid=a.air=0;
  a.moveYaw=atan2(vx,vz)
 }
 if(ground){a.airJump=0;a.airDash=0;a.wallCount=0;a.diving=0}
 if(a.wallWait>0)a.wallWait--;
 if(a.skid>0)a.skid--;
 if(a.slideQueue>0)a.slideQueue--;
 if(!want)a.lockSlide=0;
 if(active&&i.dash&&!a.roll&&!a.air&&!a.climb&&!a.dash){
  const down=!ground&&want;
  if((ground||(down?!a.diving:!a.airDash))&&useCell(g,a,down?.5:1)){
   a.slide=a.skid=a.sprint=0;a.dash=.26;
   let y=walk?atan2(dx,dz):a.yaw;
   if(ground){
    a.moveYaw=y;a.roll=ROLL;a.slideQueue=0;fx('roll')
   }else if(down){
    a.diving=1;a.vy=-21;a.runX*=.45;a.runZ*=.45;fx('dive')
   }else{
    a.moveYaw=atan2(sin(y)*17+a.runX*.52,cos(y)*17+a.runZ*.52);
    a.airDash=1;a.air=17;a.vy=1.36;fx('gust')
   }
  }
 }
 if(!active){a.climb=null;a.roll=a.slide=a.skid=a.air=a.sprint=0}
 if(i.duckTap&&a.roll)a.slideQueue=ROLL;
 if(active&&i.jump&&!a.climb){
  if(a.roll){
   let age=ROLL-a.roll;
   if(age>=18&&age<=33&&useCell(g,a,1)){
    launch(sin(a.moveYaw)*15.9,cos(a.moveYaw)*15.9,9.24);
    a.burst=15;fx('vaultJump')
   }
  }else if(ground){
   launch(a.runX,a.runZ,9.7);fx('jump')
  }else{
   const w=wallAt(a);
   if(w&&!a.wallWait&&useCell(g,a,a.wallCount===0?0:.5)){
    let along=-w.z*dx+w.x*dz;
    launch(w.x*9.65-w.z*along*6,w.z*9.65+w.x*along*6,a.wallCount<2?9.72:8.55);
    a.wallCount++;a.wallWait=16;a.burst=14;a.diving=0;fx('rebound')
   }else if(!a.airJump&&!a.air&&useCell(g,a,1)){
    a.airJump=1;a.diving=0;a.vy=9.27;fx('double')
   }
  }
 }
 if(!a.ground&&active&&!a.wallWait&&!a.roll&&!a.air&&!a.climb&&!want&&walk>.6&&a.vy<3.8&&a.vy>-6){
  const q=wallAt(a);
  if(q&&q.h&&q.h-a.y>.04&&q.h-a.y<1.66&&q.x*dx+q.z*dz<-.53){
   let x=q.px-q.x*.48,z=q.pz-q.z*.48;
   if(!boxes.some(b=>b[4]>q.h+.01&&x>b[0]-.52&&x<b[3]+.52&&z>b[2]-.52&&z<b[5]+.52)){
    a.climb={start:n,p:pos(a),x,z,h:q.h};a.moveYaw=atan2(-q.x,-q.z);fx('edge')
   }
  }
 }
 if(a.climb){
  let b=a.climb,u=clamp((n-b.start+1)/22,0,1),v=u*u*(3-2*u);
  a.x=mix(b.p[0],b.x,v);a.z=mix(b.p[2],b.z,v);a.y=mix(b.p[1],b.h,1-(1-u)**3)+sin(PI*u)*.24;
  a.runX=a.runZ=a.vy=a.walk=0;a.crouch=.57;
  if(u>=1){a.climb=null;a.ground=true;a.land=.65;fx('land',.55)}
  return true
 }
 if(a.roll&&(a.slideQueue||want)&&a.roll<=ROLL-9){a.roll=0;a.skid=9}
 if(active&&a.ground&&!a.roll&&(want||a.slideQueue)&&!a.slide&&!a.lockSlide&&(a.skid||a.walk>8.85)){
  let v=hypot(a.runX,a.runZ);
  if(!a.skid&&v>1)a.moveYaw=atan2(a.runX,a.runZ);
  a.slideSpeed=a.skid?max(13.78,v):clamp(v*1.14,10.48,15.92);
  a.slide=1;a.skid=a.slideQueue=a.sprint=0;a.lockSlide=1;fx('slide')
 }
 if(a.slide&&(!a.ground||!want&&a.slide>17||a.slideSpeed<3.26))a.slide=0;
 let sprint=active&&a.ground&&!want&&walk>.85&&!i.fire&&!i.zoom&&!a.roll&&!a.slide&&!a.slow&&!a.skid;
 a.sprint=clamp(a.sprint+(sprint?1/45:-.106),0,1);
 let pace=speed+(a.type?2.97:3.47)*a.sprint**2;
 const wasRoll=a.roll>0,wasAir=a.air>0;
 if(a.roll){
  let phase=1-a.roll/ROLL,v=9.78+6.65*sin(PI*phase);
  a.runX=sin(a.moveYaw)*v;a.runZ=cos(a.moveYaw)*v;
  if(!--a.roll)a.skid=13
 }else if(a.air){
  a.runX=sin(a.moveYaw)*17.95;a.runZ=cos(a.moveYaw)*17.95;
  a.vy=.17;if(!--a.air)a.burst=11
 }else if(a.slide){
  let theta=atan2(dx,dz)-a.moveYaw;
  if(walk>.1)a.moveYaw+=clamp(atan2(sin(theta),cos(theta)),-.021,.021);
  a.runX=sin(a.moveYaw)*a.slideSpeed;a.runZ=cos(a.moveYaw)*a.slideSpeed;
  a.slideSpeed-=.197;a.slide++;
 }else{
  const c=want&&a.ground&&active,drag=a.run?.39:a.ground?(walk?.216:.291):a.burst?.023:.059;
  if(c)pace*=.434;
  if(a.burst>0)a.burst--;
  a.runX=mix(a.runX,dx*pace,drag);a.runZ=mix(a.runZ,dz*pace,drag);
  if(!a.skid&&walk>.1)a.moveYaw=atan2(dx,dz)
 }
 const prevY=a.vy,prevFoot=Math.floor(a.step/PI),oldX=a.x,oldZ=a.z;
 if(a.beam?.hover)a.vy=22*TICK;
 steer(a,a.runX+a.vx,a.runZ+a.vz,TICK);
 if(abs(a.x-oldX)<.001)a.runX*=.45;
 if(abs(a.z-oldZ)<.001)a.runZ*=.45;
 if(a.slide&&a.walk<1.2)a.slide=0;
 if(a.ground&&!ground&&prevY< -3.4){
  const intensity=clamp(-prevY/10,.33,1.52);
  a.land=intensity;fx('land',intensity);a.diving=0;
  if(want&&a.walk>8.85){a.skid=6;a.slideQueue=5}
 }
 if(a.ground&&a.walk>2&&!a.roll&&!a.slide&&prevFoot!==Math.floor(a.step/PI))fx('foot',a.walk/10);
 let fold=a.slide?.995:wasRoll?.84:want&&active&&a.ground?.89:0;
 a.crouch=mix(a.crouch,fold,.31);
 a.rush=mix(a.rush,clamp((a.walk-7)/9,0,1),.18);
 a.vx*=.88;a.vz*=.88;
 return wasRoll||wasAir
}

function act(g,a,i){
 let t=a.t,flame=a.type,dt=TICK,data=HEROES[flame];
 if(i.buy!=null)upgrade(g,a,i.buy);
 if(a.hp<=0){
  a.dead-=dt;if(a.dead<=0){
   let fresh=spawn(t,flame);
   for(let k of [...Object.keys(progress()),'deaths','kills','cs','max','stock','cd','bot','sandbox'])fresh[k]=a[k];
   fresh.energy=cells(fresh)*CELL;fresh.hp=fresh.max;g.h[t]=fresh;g.fx.push(['spawn',t])
  }return
 }
 a.energy=min(CELL*cells(a),a.energy+1);
 a.land*=.81;
 const keys=flame?[i.q,i.e,i.c,i.f]:[i.e,i.c,i.q,i.f];
 for(let j=0;j<4;j++){
  if(keys[j]&&a.ranks[j]===-1){
   if(!upgrade(g,a,j)&&!a.bot)g.fx.push(['locked',t,j]);
   keys[j]=false
  }
  if(a.cd[j]>0){
   a.cd[j]=max(0,a.cd[j]-dt);
   if(a.cd[j]===0){
    a.stock[j]=min(a.stock[j]+1,charges(a,j));
    if(a.stock[j]<charges(a,j))a.cd[j]=cooldown(a,j);
   }
  }
  a.gate[j]=max(0,a.gate[j]-dt)
 }
 for(let k of ['safe','dash','shield','boost','powerTime','mineNext','punch','plant','spray','run','cloak','dance'])if(a[k]>0)a[k]=max(0,a[k]-dt);
 if(a.type===2&&a.cloak>0&&a.cloak<=dt*1.01)reveal(g,a);
 a.fire=max(0,a.fire-dt*(a.suppressed>0?.73:1));
 if(a.reload>0&&(a.reload=max(0,a.reload-dt))===0){a.ammo=data.mag;g.fx.push(['magazine',pos(a,1),a.t])}
 if(!a.safe)heal(a,dt*(dist(a,g.b[t])<10?56:13));
 a.yaw=i.yaw;a.pitch=i.pitch;
 if(a.sleep>0||a.stun>0||a.launch||a.pull||dizzy(a,g.tick)){a.dance=0;a.run=0;a.beam=null;a.wind=0;if(a.sleep>0)steer(a,0,0,dt);a.swing=null;endMotion(a);a.crouch*=.7;return}
 if(a.root>0){endMotion(a);a.run=0;keys[1]=a.type===1?false:keys[1];a.runX=a.runZ=0;i={...i,x:0,z:0,jump:false,dash:false,hold:false};a.swing=null}
 if(!a.dance&&!a.roll&&!a.air&&!a.climb&&!a.root)startMelee(g,a,i);
 if(a.swing)reveal(g,a);
 if(a.swing||blocking(a,g.tick)){
  endMotion(a);a.crouch*=.68;
  const s=a.swing,fly=s?.phase==='fly',d=fly?22.5:data.speed*(a.slow>0?.36:.59);
  let mx=fly?sin(s.yaw):cos(a.yaw)*i.x+sin(a.yaw)*i.z,mz=fly?cos(s.yaw):-sin(a.yaw)*i.x+cos(a.yaw)*i.z;
  let k=d/max(1,hypot(mx,mz));
  steer(a,mx*k+a.vx,mz*k+a.vz,dt);a.vx*=.88;a.vz*=.88;return
 }
 if(!a.roll&&!a.climb&&flame===1&&keys[1]){
  if(a.run>0){if(a.run<2.1)a.run=0}
  else if(ready(a,1)){spend(a,1);a.run=2.55;a.soot=0;g.fx.push(['dash',pos(a,1),t])}
 }
 if(!a.roll&&!a.climb&&flame<2&&keys[3]){
  if(a.beam&&a.beam.d<5.4)a.beam=null;
  else if(!a.beam&&!a.fuse&&ready(a,3)){
   spend(a,3);
   if(flame){a.fuse=3.25;g.fx.push(['mark',pos(a),t])}
   else{a.beam={d:5.82,p:pos(a,1.56),next:0,hover:!a.ground};g.fx.push(['charge',pos(a,1),t])}
  }
 }
 let x=i.x,z=i.z,L=max(1,hypot(x,z)),dx=(cos(a.yaw)*x+sin(a.yaw)*z)/L,dz=(-sin(a.yaw)*x+cos(a.yaw)*z)/L;
 let speed=(data.speed+(a.cloak>0?(a.ranks[1]>=1?5:3):0)+(a.burstEnd>g.tick?2:0)+(owns(a,22)?1:0)+(a.boost>0?5:0))*(i.zoom?.71:1)*(a.slow>0?.68:1);
 if(a.run>0){
  speed=(z>0?17:10)*(a.slow>0?.84:1);
  let y=a.yaw+x*.48;dx=sin(y);dz=cos(y);
  a.soot-=dt;
  if(a.soot<=0){a.soot=.1;g.zones.push({p:pos(a,.1),t:a.t,d:a.ranks[1]>=2?5:4})}
 }
 if(a.beam)speed*=.32;if(a.dance>0)speed*=.68;
 if(moveHero(g,a,i,dx,dz,speed)){a.wind=0;return}
 if(a.beam){a.beam.zoom=i.zoom?1:0;beamTick(g,a);return}
 if(flame>=2){if(otherCast(g,a,i,keys))return}
 else if(flame){
  if(keys[0]&&ready(a,0))napalm(g,a);
 }else{
  if(keys[2]&&ready(a,2)&&!a.hook)castHook(g,a,i);
  if(keys[1]&&ready(a,1)){
   let b=i.self?a:closeTarget(g,a,6.45,!!i.ally,.13);
   if(b)mine(g,a,b);else if(a.hook)a.mineNext=1.6;else if(!a.bot)g.fx.push(['miss',t,1])
  }
  if(keys[0]&&ready(a,0)){
   upper(g,a,!!i.ally)
  }
 }
 if(a.run>0)return;
 if(i.reload&&a.ammo<data.mag&&!a.reload)a.reload=data.reload;
 a.wind=(!flame&&(i.fire||i.zoom)&&!a.reload)?min(.24,a.wind+dt):max(0,a.wind-dt*3);
 if(i.fire&&!a.fire&&!a.reload&&a.ammo&&(flame||a.wind>=(a.powerTime>0?.035:.18))){
  let r=flame===3?(owns(a,10)?21:17):flame?34:(a.powerTime>0?64:32)+a.level*.48;
  let {hit,p,head}=flame===3?heroTarget(g,a,i,r):trace(g,a,i.yaw,i.pitch,.07,r,i.zoom?1:0);
  reveal(g,a);
  if(flame===3){
   head=false;
   const stay=allUnits(g).find(b=>b.id===a.link&&b.hp>0&&a.linkEnd>g.tick&&dist(a,b)<r&&enemyVisible(a,b)&&dot(unit(sub(pos(b,1),pos(a,1))),aimDir(i.yaw,i.pitch))>.87);
   if(!hit&&stay){hit=stay;p=pos(hit,1)}
  }
  let orb=airTarget(g,a,i.yaw,i.pitch,i.zoom?1:0,min(r+3,hypot(...sub(p,cameraFor(a,a.yaw,a.pitch,i.zoom?1:0).o))+.12));
  g.book[a.t].shots++;if(hit&&!orb||orb)g.book[a.t].hits++;
  a.fire=data.rate/(1+(owns(a,9)?.14:0)+(a.burstEnd>g.tick?.42:0));if(!a.slide)a.ammo--;a.shield=0;
  fireLine(g,a,orb?pos(orb):p,['gun','fire','silk','ghast'][flame]);
  if(!orb&&!hit&&hypot(...sub(p,pos(a,1)))<r-.1)g.fx.push(['chip',p,a.t,a.yaw]);
  if(!orb&&hit&&head)g.fx.push(['critical',p,a.t]);
  if(orb)claim(g,orb,t);
  else if(hit){
   let dealt=hurt(g,hit,data.power*falloff(a,hypot(hit.x-a.x,hit.z-a.z,hit.y-a.y))*(head?1.45:1)*(a.powerTime>0?1.3:1),a);
   if(flame===1)heat(g,a,hit,head);
   if(dealt&&flame===2)focus(g,a,hit,head?3:1);
   if(dealt&&flame===3){a.link=hit.id;a.linkEnd=g.tick+17;drain(g,a,hit)}
  }
  if(!a.ammo)a.reload=data.reload
 }
}
function updateWorld(g){
 witchcraft(g);
 for(let a of g.h)if(a.hp>0){
  hookStep(g,a);
  if(a.fuse>0){
   a.fuse=max(0,a.fuse-TICK);
   if(!a.fuse)shock(g,a,pos(a,1),a.ranks[3]===3?14:9,185+(a.ranks[3]>=1?100:0)+(a.ranks[3]===3?55:0),'blast');
  }
 }
 let units=allUnits(g);
 for(let m of units){
  if(m.hp<=0)continue;
  if(m.sleep>0&&m.sleep<=TICK&&m.nightmare)debuff(m,'slow',1.8);
  for(let k of ['sleep','root','stun','mark','slow','suppressed','coat','keep','trailTime','ember'])if(m[k]>0)m[k]=max(0,m[k]-TICK);
  if(!m.keep&&m.heat>0)m.heat=max(0,m.heat-TICK*.25);
  if(!forced(g,m)&&(m.stun>0||dizzy(m,g.tick))&&m.hero)steer(m,0,0,TICK);
  if(m.burn>0){
   m.burn=max(0,m.burn-TICK);m.dot-=TICK;
   let a=g.h[m.source];
   if(m.dot<=0){m.dot=.25;hurt(g,m,(a.ranks[2]>=1?40:24)*.25,a,'burn')}
  }
  if(g.zones.some(z=>z.t!==m.t&&hypot(m.x-z.p[0],m.z-z.p[2])<2.05&&abs(m.y-z.p[1])<2.1))m.ember=.78;
  if(m.ember>0&&!m.trailTime){
   let a=g.h[1-m.t];m.trailTime=.25;
   hurt(g,m,(a.ranks[1]>=2?72:52)*.25,a,'trail');heat(g,a,m,false,true)
  }
 }
 for(let b of g.bombs){
  let m=units.find(u=>u.id===b.id&&u.hp>0);
  if(m)b.p=pos(m,m.hero?1.54:.95);else b.id=-1;
  b.d-=TICK;
  if(b.d<=0){
   let a=g.h[b.t],strength=b.strength;
   shock(g,a,b.p,8,strength,'mine');
   if(b.own&&m&&a.hp>0){a.hp=max(1,a.hp-strength*.2);a.safe=3}
  }
 }
 g.bombs=g.bombs.filter(b=>b.d>0);
 g.zones=g.zones.filter(z=>(z.d-=TICK)>0)
}
function blank(t=0){return {yaw:PI*t+.106,pitch:-.09,x:0,z:0}}
function ai(g,t){
 let a=g.h[t],enemy=g.h[1-t],base=g.b[1-t],i=blank(t),s=sign(t),time=g.tick*TICK;
 if(!a.hp)return i;
 if(!a.sandbox&&wallet(a)>=1800&&a.bag.length<8&&a.hp>a.max*.25&&!(a.nextTrip>g.tick)&&dist(a,g.b[t])<32)a.returning=true;
 if(a.returning&&inStore(a)){a.returning=false;a.nextTrip=g.tick+1800}
 let candidates=[...g.c,enemy,base].filter(b=>b.summon!=='grave'&&b.t!==t&&b.hp>0&&!b.shield&&dist(a,b)<32&&enemyVisible(a,b));
 let rating=b=>dist(a,b)+(b.hero?-5:b.tower?(protectedBase(g,b)?38:2):0);
 candidates.sort((v,w)=>rating(v)-rating(w));
 let b=candidates[0],near=dist(a,base),retreat=a.hp<a.max*.24&&dist(a,g.b[t])>4;
 let safe=protectedBase(g,base),siege=!enemy.hp||g.wave>=7&&dist(a,enemy)>23;
 let tx=s*(1.15+sin(time*1.64)*1.43),tz=s*(safe?15:23);
 if(b){
  let d=dist(a,b);
  tz=b.z-s*(b.hero?8.3+2.6*sin(time*1.21):a.type?11:9);
  if(safe)tz=s*min(15.85,tz*s);
  if(b.hero&&d<17)tx=clamp(b.x-bend(b.z)+sin(time*1.9)*2.9,-3.2,3.2);
  let dy=(b.hero?1.06-low(b)*.6:b.tower?3.35:.83)+b.y-a.y-(a.type?2:2.18)+low(a);
  i.yaw=atan2(b.x-a.x,b.z-a.z)-Math.asin(min(.94,1.23/max(.1,d)))+.071*sin(time*4.2)+.018*cos(time*10);
  i.pitch=atan2(dy,max(.4,d))+.023*sin(time*3.1);
  i.fire=(!b.tower||!safe||siege&&near<24)&&(!b.hero||time%2.1<1.6);
  if(a.type===2){
   i.q=b.hero&&d<21&&!b.sleep&&!a.dance&&a.ranks[0]>=0;
   i.e=b.hero&&d>8&&d<22&&!a.cloak&&!a.dance&&a.ranks[1]>=0&&(!ready(a,0)||a.hp<a.max*.5);
   i.f=b.hero&&d<13&&!a.dance&&a.ranks[3]>=0;
   if(a.cloak>0&&d>10){i.fire=false;tz=b.z-s*3}
   if(b.sleep>1.3&&d>8){i.fire=false;i.f=false;tz=b.z-s*5}
   if(i.q&&ready(a,0)&&d>10)i.fire=false
  }else if(a.type===3){
   i.q=!b.tower&&d<16&&a.ranks[0]>=0;
   i.e=!b.tower&&d<14&&a.ranks[1]>=0;
   i.f=d<16&&a.ranks[3]>=0;
  }else if(a.type){
   i.q=d<18&&(!b.tower)&&(b.hero||!g.c.some(m=>m.t!==t&&m.hp<65));
   i.e=b.hero&&d<7&&near>22&&!a.run&&a.ranks[1]>=0&&a.hp<a.max*.8;
   i.f=b.hero&&d<8.5&&a.ranks[3]>=0;
  }else{
   i.q=b.hero&&d<28&&d>5&&a.ranks[2]>=0;
   i.c=b.hero&&d<6.4||!!a.hook;
   i.e=b.hero&&d<4&&(!ready(a,1)||a.ranks[1]<0);
   i.f=d<29&&b.hero&&!a.beam&&a.ranks[3]>=0;
  }
 }
 let pickup=g.orbs.find(o=>!o.air&&o.t===t&&dist(a,o)<15);
 if(pickup&&(!b||!b.hero)){tx=pickup.x-bend(pickup.z);tz=pickup.z}
 let orb=g.orbs.find(o=>o.air&&o.age>.55&&!o.taken&&o.id%3===0&&dist(a,o)>4&&dist(a,o)<25);
 if(orb&&(!b||!b.hero)){
  let l=dist(a,orb);i.yaw=atan2(orb.x-a.x,orb.z-a.z)-Math.asin(1.23/l);
  i.pitch=atan2(orb.y-a.y-(a.type?2:2.18),l);i.fire=true;
 }
 if(retreat){tz=-s*30;tx=s*2.7}
 if(b?.tower&&safe&&siege&&!retreat)tz=16.95*s;
 if(near<16&&safe){tz=14*s;tx=2*s}
 let local=a.x-bend(a.z);
 if(abs(local)>3.55){tx=1.45*s;if(a.walk<.3&&a.ground)i.jump=true}
 const ahead=clamp(tz-a.z,-3.42,3.42);
 tx=clamp(tx,-3.36,3.36)+bend(a.z+ahead);
 if(abs(a.z)>30.5&&abs(a.x)<2.33){tx=2.94*s;if(abs(a.z)>32.3)tz=a.z}
 if(a.returning){tz=-s*30.7;tx=-s*4.52}
 let mx=clamp((tx-a.x)*1.05,-1,1),mz=clamp((tz-a.z)*1.05,-1,1);
 i.x=mx*cos(i.yaw)-mz*sin(i.yaw);i.z=mx*sin(i.yaw)+mz*cos(i.yaw);
 if(!b&&a.ammo<11)i.reload=true;
 const rhythm=(g.tick+t*53)%213;
 if(!a.beam&&!a.run&&!a.swing&&a.energy>=CELL&&a.ground&&!a.roll&&!a.slide&&!a.dash){
  if(retreat&&rhythm%75<6||b?.hero&&rhythm===17&&dist(a,b)>8||g.b[1-t].bolt?.who===t)i.dash=true
 }
 if(a.roll>0&&a.roll<14&&dist(a,enemy)>6||a.slide&&a.slide<21||!a.roll&&b?.hero&&rhythm>148&&rhythm<177&&a.walk<8)i.duck=true;
 botCombat(g,a,enemy,i,retreat);
 return i;
}
function timeStep(g,inputs){
 if(g.win!==-1)return;
 if(++g.tick%WAVE===0)wave(g);
 const commands=g.h.map((a,t)=>inputs[t]||ai(g,t));
 for(let a of g.h)if(a.hp&&a.guardNext===g.tick&&!a.guardWon)g.fx.push(['guardReady',a.t]);
 for(let t=0;t<2;t++)if(!g.h[t].sleep&&!g.h[t].dance)defend(g,g.h[t],commands[t]);
 for(let t=0;t<2;t++){
  g.h[t].bot=!inputs[t];if(!inputs[t]){autoBuild(g,g.h[t]);shopAI(g,g.h[t])}
  act(g,g.h[t],commands[t]);
  if(g.win!==-1)return;
 }
 for(let a of g.h)settleMelee(g,a);
 updateWorld(g);
 let all=[...g.c,...g.h,...g.b],queued=[];
 for(let m of [...g.c,...g.b]){
  if(m.hp<=0)continue;
  if(m.summon){summonStep(g,m);continue}
  if(m.sleep>0||m.stun>0||m.launch||m.pull){m.walk=0;continue}
  if(!m.tower&&(m.y>0||m.vy>0))steer(m,clamp((bend(m.z)+m.lane-m.x)*5,-5,5),sign(m.t)*3.95,TICK);
  if(m.shove>.035&&!m.tower){
   if(!m.vy)m.vy=0;
   steer(m,sin(m.impactYaw)*m.shove,cos(m.impactYaw)*m.shove,TICK);m.shove*=.76
  }
  let tower=m.tower,r=tower?TOWER_RANGE:m.tank?6.6:10.3;
  m.fire=max(0,m.fire-TICK*(m.suppressed>0?.73:1));
  let best=100,target=null;
  for(let b of all){
   if(b.summon==='grave'||b.summon==='skull'||b.t===m.t||!b.hp||b.shield>0||tower&&b.tower)continue;
   let d=dist(m,b);
   if(d>r+(b.tower?1.6:0))continue;
   let score=d+(b.hero?(tower?24:5):b.tower?13:0);
   if(score<best&&enemyVisible(m,b)){target=b;best=score}
  }
  if(tower){towerStep(g,m,target);continue}
  if(target){
   m.walk=0;m.yaw=atan2(target.x-m.x,target.z-m.z);
   if(!m.fire){
    queued.push([m,target]);m.fire=m.tank?.91:1.06;
   }
  }else if(!tower&&!m.root){
   let dz=sign(m.t)*4.5*TICK*(m.slow>0?.67:1)/hypot(1,slope(m.z));
   const lane=bend(m.z+dz)+m.lane;
   let dx=clamp(lane-m.x,-.083,.083);
   m.yaw=atan2(dx,dz);
   if(!m.y&&!m.vy){
    m.vy=0;steer(m,dx/TICK,clamp(dz,-30.5-m.z,30.5-m.z)/TICK,TICK);
    if(m.walk<.35&&abs(m.z)<30)m.vy=8.77
   }
  }
 }
 for(let [m,b] of queued){
  if(!b.hp)continue;
  creepShot(g,m,b)
 }
 moveRounds(g);
 g.c=g.c.filter(m=>m.hp>0);soulTick(g);
}

// Fixed 60 Hz simulation. Peers submit controls, never scores, positions or purchases' prices.
function room(type,send,other=type^1){
 let g=null,ready=[false,false],inputs=[blank(),blank(1)],last=[0,0],countdown=0;
 const heroes=[type,other],present=[true,true],inside=[true,true];
 let round=0;
 const active=()=>!!g&&g.win===-1;
 const start=()=>({op:'start',type:heroes[0],other:heroes[1],round});
 const state=()=>({op:'state',g,wait:countdown,round});
 const both=m=>{send(0,m);send(1,m)};
 function hello(){
  if(active())return;
  for(let t=0;t<2;t++)if(present[t]){
   if(inside[t])send(t,{op:'room',type:heroes[0],other:heroes[1],present:[...present],ready:[...ready],inside:[...inside],round});
   else if(inside[1-t])send(t,{op:'invite'})
  }
 }
 function finish(){
  both(state());g.fx=[];ready=[false,false];inside.fill(false)
 }
 function award(t,reason){
  if(!active())return;
  g.win=t;g.reason=reason;finish()
 }
 function status(t,on){
  present[t]=on;
  if(!active()){
   ready[t]=false;
   if(on)inside[t]=true;
   hello();return
  }
  inputs=inputs.map((p,j)=>({...blank(j),yaw:p.yaw,pitch:p.pitch}));
  if(on){send(t,{...start(),resume:true});send(t,state())}
  both({op:'pause',waiting:!present.every(Boolean)})
 }
 function receive(t,m){
  if(!m||typeof m!=='object'||!present[t])return;
  if(m.op==='ping'){send(t,{op:'pong',ts:m.ts});return}
  if(!active()){
   if(m.op==='rematch'){inside[t]=true;hello();return}
   if(!inside[t])return;
   if(m.op==='pick'&&!ready[t]&&Number.isInteger(m.type)&&m.type>=0&&m.type<4){
    heroes[t]=m.type;hello();return
   }
   if(m.op==='cancel'){ready[t]=false;hello();return}
   if(m.op!=='ready')return;
   ready[t]=true;hello();
   if(ready.every(Boolean)&&present.every(Boolean)&&inside.every(Boolean)){
    round++;g=startGame(heroes[0],heroes[1]);g.fx=[];
    inputs=[blank(),blank(1)];last=[0,0];countdown=180;
    both(start());both(state())
   }
   return
  }
  if(m.op==='giveup'){award(1-t,'giveup');return}
  if(!present.every(Boolean))return;
  if(m.op==='trade'){let success=trade(g,g.h[t],m.id,m.sale===true);send(t,{op:'bought',ok:success});return}
  if(m.op==='buy'){upgrade(g,g.h[t],m.n);return}
  if(m.op!=='input'||!Number.isFinite(m.yaw)||!Number.isFinite(m.pitch))return;
  let a=inputs[t];
  a.yaw=clamp(m.yaw,-1e5,1e5);a.pitch=clamp(m.pitch,-1.05,1.05);
  a.x=Number.isFinite(m.x)?Math.sign(m.x):0;a.z=Number.isFinite(m.z)?Math.sign(m.z):0;
  a.fire=!!m.fire;a.zoom=!!m.zoom;a.hold=!!m.hold;a.duck=!!m.duck;
  for(let k of pulses)a[k]=a[k]||!!m[k];
  last[t]=g.tick
 }
 const pulses=['dash','jump','duckTap','q','e','c','f','ally','self','melee','guard','reload','tap'];
 function step(){
  if(!active()||!present.every(Boolean))return;
  if(countdown>0){
   if(--countdown===0)g.fx.push(['wave',1])
  }else{
   for(let j=0;j<2;j++)if(g.tick-last[j]>21)inputs[j]={...blank(j),yaw:inputs[j].yaw,pitch:inputs[j].pitch};
   timeStep(g,inputs.map(i=>({...i,fire:i.fire||i.tap})));
   for(let i of inputs)for(let k of pulses)i[k]=false;
  }
  if(g.win!==-1){finish();return}
  if(countdown%3===0&&g.tick%3===0){both(state());g.fx=[]}
 }
 return {receive,step,hello,status,award,active};
}
function wireJSON(m){
 // Health, timing and all simulation calculations stay full precision in the authority.
 return JSON.stringify(m,(key,v)=>key==='recentHits'?undefined:typeof v==='number'&&!Number.isInteger(v)?Math.round(v*10000)/10000:v)
}
export {PI,sin,cos,hypot,abs,min,max,sqrt,clamp,mix,add,sub,mul,dot,cross,unit,up,dist,pos,aimDir,right,sign,TICK,WAVE,TOWER_RANGE,COST,SKILLS,HEROES,stores,categories,tints,goods,owns,wallet,cells,inStore,trade,MILESTONES,readyToBuy,charges,cooldown,upgrade,gain,airTarget,train,bend,span,blocks,scenery,bulletGain,spellGain,reviveDelay,low,solid,cameraFor,trace,spawn,SIDES,FLAG,startGame,wave,protectedBase,allUnits,hiddenFrom,focus,heat,ready,shock,mine,BLOCK,RIPOSTE,CHARGE,blocking,dizzy,falloff,counter,LOCK,BOLT,CELL,ROLL,motionStart,blank,timeStep,room,wireJSON};
