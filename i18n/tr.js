const fs=require('fs'),ac=require('acorn');
const P='/home/claude/copione-repo/index.html';const src=process.argv[2]||P;const html=fs.readFileSync(src,'utf8');const i0=html.lastIndexOf('<script>')+8,i1=html.lastIndexOf('</script>'),js=html.slice(i0,i1);
const ast=ac.parse(js,{ecmaVersion:'latest',ranges:true});
const SKIP=new Set(fs.existsSync('skip.txt')?fs.readFileSync('skip.txt','utf8').split('\n').filter(Boolean):[]);
const msgs=new Map();
const strip=s=>s.replace(/<[^>]*>/g,'').replace(/\{\d+\}/g,'').replace(/&[a-z]+;/g,' ');
const human=s=>/[A-Za-zÀ-ú]{2}/.test(strip(s));
const TECH=/^(#|\.[a-z\[]|\[|--|https?:|api\/|data:|[a-z]+[A-Z][A-Za-z]*$|[a-z0-9_\-:]+$|X-|application\/|[A-Z]+-\d|Content-|Bearer |multipart|text\/)|:\s*(none|0|#|var)|^<(path|circle|rect)|[a-z]+=\{|^[a-z]+\[|^[\w#. >:\-,\[\]="']*[#.][a-z]\w*[\w#. >:\-,\[\]="']*$/;
const add=(m,node)=>{if(!msgs.has(m))msgs.set(m,js.slice(0,node.start).split('\n').length);return m};
const q=s=>"'"+s.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\n/g,'\\n')+"'";
const okMsg=s=>human(s)&&!SKIP.has(s);
const INL=/^<\/?(b|i|em|strong|a|br|u|code)(\s|>|\/)/i;
// spezza un testo html in messaggi; mk(msg,args) produce il codice, raw(t) il testo invariato
function seg(full,node,mk,raw){let out='';const tk=full.split(/(<[^>]*>)/);let run=[];
 const flush=()=>{if(!run.length)return;let a=0,b=run.length;const isT=t=>t.startsWith('<');
  while(a<b&&(isT(run[a])||!human(run[a])&&!/\u0001/.test(run[a])))a++;while(b>a&&(isT(run[b-1])||!human(run[b-1])&&!/\u0001/.test(run[b-1])))b--;
  // tag aperti dentro il messaggio: allarga finché è bilanciato
  let mid=run.slice(a,b).join('');const bal=s=>{let d=0;for(const t of s.match(/<\/?[a-z]+/gi)||[]){if(/<br/i.test(t))continue;d+=t[1]==='/'?-1:1;if(d<0)return -1}return d};
  while(bal(mid)!==0){if(bal(mid)>0&&b<run.length)b++;else if(bal(mid)<0&&a>0)a--;else break;mid=run.slice(a,b).join('')}
  out+=raw(run.slice(0,a).join(''));
  const lead=(mid.match(/^\s*/)||[''])[0],tail=mid.trim()?(mid.match(/\s*$/)||[''])[0]:'';let core=mid.trim();
  const args=[];let m=core.replace(/\u0001(\d+)\u0002/g,(x,n)=>{args.push(+n);return'{'+(args.length-1)+'}'});
  if(core&&okMsg(m)){out+=raw(lead)+mk(add(m,node),args)+raw(tail)}else out+=raw(mid);
  out+=raw(run.slice(b).join(''));run=[]};
 for(const t of tk){if(!t)continue;if(t.startsWith('<')&&!INL.test(t)){flush();
   out+=t.split(/((?:title|placeholder|aria-label|alt)="[^"]*")/).map(p=>{const m=p.match(/^(title|placeholder|aria-label|alt)="([^"]*)"$/);if(!m)return raw(p);const args=[];const s=m[2].replace(/\u0001(\d+)\u0002/g,(x,n)=>{args.push(+n);return'{'+(args.length-1)+'}'});return okMsg(s)?raw(m[1]+'="')+mk(add(s,node),args)+raw('"'):raw(p)}).join('')}
  else run.push(t)}
 flush();return out}
const esT=s=>s.replace(/\\/g,'\\\\').replace(/`/g,'\\`').replace(/\$\{/g,'\\${').replace(/[\u0000\u0003-\u0009\u000b-\u001f\u007f\u00a0\u00ad\u200b-\u200f\u2028\u2029\ufeff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
function gen(n,p,k){if(n.type==='CallExpression'&&n.callee.name==='_t'){const a=n.arguments[0];if(a.type==='Literal'&&a.value)add(a.value,n);return js.slice(n.start,n.end)} // restituisce il codice trasformato del nodo
 if(n.type==='Literal'&&typeof n.value==='string'){const v=n.value;
  if(p.type==='BinaryExpression'&&/^[!=]==?$/.test(p.operator)||p.type==='Property'&&k==='key'||p.type==='MemberExpression'||p.type==='SwitchCase'||(!/<[a-z]/i.test(v)&&TECH.test(v))||!human(v)||!/[A-ZÀ-Ú]|\s|[àèéìòù]/.test(v))return js.slice(n.start,n.end);
  if(/<[a-z]/i.test(v)){const c=seg(v,n,(m)=>'${_t('+q(m)+')}',esT);return c.includes('${_t(')?'`'+c+'`':js.slice(n.start,n.end)}
  if(!okMsg(v.trim()))return js.slice(n.start,n.end);
  const l=v.match(/^\s*/)[0],t=v.match(/\s*$/)[0];add(v.trim(),n);const c='_t('+q(v.trim())+')';return l||t?'('+(l?q(l)+'+':'')+c+(t?'+'+q(t):'')+')':c}
 if(n.type==='TemplateLiteral'&&p.type!=='TaggedTemplateExpression'){let s='';n.quasis.forEach((x,j)=>{s+=x.value.cooked;if(j<n.expressions.length)s+='\u0001'+j+'\u0002'});
  const ex=n.expressions.map(e=>gen(e,n,'expressions'));const same=()=>'`'+n.quasis.map((x,j)=>x.value.raw+(j<ex.length?'${'+ex[j]+'}':'')).join('')+'`';const back=t=>esT(t).replace(/\u0001(\d+)\u0002/g,(x,j)=>'${'+ex[j]+'}');
  if((!/<[a-z]/i.test(s)&&TECH.test(s))||SKIP.has(s))return same();
  const c=seg(s,n,(m,a)=>'${_t('+q(m)+(a.length?','+a.map(j=>/^[\w.$\[\]']+(\(.*\))?$/.test(ex[j])?ex[j]:'('+ex[j]+')').join(','):'')+')}',back);return c.includes('${_t(')?'`'+c+'`':same()}
 let out='',pos=n.start;const ch=[];for(const key in n){const v=n[key];if(key==='type')continue;if(Array.isArray(v))v.forEach(x=>x&&typeof x.type==='string'&&ch.push([x,key]));else if(v&&typeof v.type==='string')ch.push([v,key])}
 ch.sort((a,b)=>a[0].start-b[0].start);let last=-1;for(const[x,key]of ch){if(x.start<pos)continue;out+=js.slice(pos,x.start)+gen(x,n,key);pos=x.end}
 return out+js.slice(pos,n.end)}
const r=js.slice(0,ast.start)+gen(ast,{type:''},'')+js.slice(ast.end);
ac.parse(r,{ecmaVersion:'latest'});
fs.writeFileSync('out.html',html.slice(0,i0)+r+html.slice(i1));
for(const r of ['Protagonista','Antagonista','Coprotagonista','Secondario','Comprimario','Comparsa'])if(!msgs.has(r))msgs.set(r,0);
fs.writeFileSync('msgs.txt',[...msgs.keys()].map((m,j)=>j+'|'+m.replace(/\n/g,'\\n')).join('\n')+'\n');
console.log(msgs.size,'messaggi');
