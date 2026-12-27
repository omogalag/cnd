(function(g){
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=a=>{let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)};
const unb=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(password,salt){if(!crypto.subtle)throw Error('Abre esta herramienta en HTTPS o localhost.');const base=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
g.CND={async seal(data,p){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(p,salt),enc.encode(JSON.stringify(data)));return {version:1,kdf:'PBKDF2-SHA256',iterations:600000,cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(ciphertext))}},async open(obj,p){if(obj.version!==1||obj.iterations!==600000||obj.cipher!=='AES-256-GCM')throw Error('Formato cifrado no válido');return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb(obj.iv)},await key(p,unb(obj.salt)),unb(obj.data))))},validate(data){if(data.schema!==1||!Array.isArray(data.documents)||!Array.isArray(data.laws))throw Error('Formato de biblioteca incorrecto');const ids=new Set();for(const d of data.documents){if(typeof d.id!=='string'||ids.has(d.id)||!d.title?.trim()||!Array.isArray(d.tags)||!Array.isArray(d.blocks)||!Array.isArray(d.quiz)||d.tags.some(t=>typeof t!=='string'||!/^#[\p{L}\p{N}_-]+$/u.test(t)))throw Error('Tema inválido: '+d.title);ids.add(d.id);for(const b of d.blocks)if(typeof b.heading!=='string'||typeof b.text!=='string'||(!b.heading.trim()&&!b.text.trim()))throw Error('Apartado inválido: '+d.title);for(const q of d.quiz)if(!q.question?.trim()||!Array.isArray(q.options)||q.options.length<2||q.options.some(o=>typeof o!=='string'||!o.trim())||!Number.isInteger(q.correct)||q.correct<0||q.correct>=q.options.length||typeof q.explanation!=='string')throw Error('Pregunta inválida: '+d.title)}for(const l of data.laws){if(!l.title?.trim()||!Array.isArray(l.tags)||l.tags.some(t=>typeof t!=='string'||!/^#[\p{L}\p{N}_-]+$/u.test(t))||typeof l.description!=='string'||!/^https?:\/\//i.test(l.url))throw Error('Norma inválida: '+l.title);new URL(l.url)}return data}};
})(globalThis);

// Migración no destructiva de la biblioteca 1.0.0. No modifica el cifrado.
(function(g){
  const base='https://omogalag.github.io/cnd/Normativa/';
  const catalog=[
    ['Constitución Política','Constitución Política.pdf','#Constitucion1991'],
    ['Decreto 1075 de 2015','Decreto 1075 de 2015.pdf','#Decreto1075'],
    ['Decreto 1421 de 2017','Decreto 1421 de 2017.pdf','#Decreto1421'],
    ['Decreto 1860 de 1994','Decreto 1860 de 1994.pdf','#Decreto1860'],
    ['Decreto 1965 de 2013','Decreto 1965 de 2013.pdf','#Decreto1965'],
    ['Decreto Ley 1278 de 2002','Decreto Ley 1278 de 2002.pdf','#DecretoLey1278'],
    ['Decreto Ley 2277 de 1979','Decreto Ley 2277 de 1979.pdf','#DecretoLey2277'],
    ['Ley 1098 de 2006','Ley 1098 de 2006.pdf','#Ley1098'],
    ['Ley 115 de 1994','Ley 115 de 1994.pdf','#Ley115'],
    ['Ley 1618 de 2013','Ley 1618 de 2013.pdf','#Ley1618'],
    ['Ley 1620 de 2013','Ley 1620 de 2013.pdf','#Ley1620'],
    ['Ley 1712 de 2014','Ley 1712 de 2014.pdf','#Ley1712'],
    ['Ley 1952 de 2019','Ley 1952 de 2019.pdf','#Ley1952'],
    ['Ley 715 de 2001','Ley 715 de 2001.pdf','#Ley715']
  ];
  const clean=t=>t.replace(/\s*\(\s*colombia\s*\)/gi,'').replace(/ {2,}/g,' ').trim();
  g.CND.upgrade=function(data){
    g.CND.validate(data);
    for(const d of data.documents)d.title=clean(d.title);
    if(!data.catalog101){
      for(const [title,file,tag] of catalog){
        const url=base+encodeURIComponent(file);
        if(!data.laws.some(l=>{try{return decodeURI(l.url)===decodeURI(url)}catch{return l.url===url}})){
          data.laws.push({title,description:'',url,tags:[tag]});
        }
      }
      data.catalog101=true;
    }
    return g.CND.validate(data);
  };
})(globalThis);
