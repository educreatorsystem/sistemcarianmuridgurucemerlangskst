(function(root){
 'use strict';
 const config=()=>root.SKST_CONFIG||{};
 const norm=v=>String(v==null?'':v).normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'').replace(/\s+/g,' ').trim().toUpperCase();
 const fail=(message,code='NETWORK')=>Object.assign(new Error(message),{code});
 async function textRequest(url,options={},timeout=20000){
  const controller=typeof AbortController==='function'?new AbortController():null,timer=setTimeout(()=>controller&&controller.abort(),timeout);
  try{const response=await fetch(String(url),Object.assign({mode:'cors',credentials:'omit',redirect:'follow',cache:'no-store',referrerPolicy:'no-referrer'},options,controller?{signal:controller.signal}:{}));if(!response.ok)throw fail('Sumber data tidak dapat dicapai (HTTP '+response.status+').','HTTP');return await response.text();}
  catch(error){if(error.code)throw error;throw fail(error.name==='AbortError'?'Sambungan tamat masa. Sila cuba semula.':'Pelayar belum dapat menyambung kepada sumber data.',error.name==='AbortError'?'TIMEOUT':'NETWORK');}finally{clearTimeout(timer);}
 }
 function parseRows(text){
  if(/^\s*</.test(text))throw fail('Sumber CSV tidak sah. Semak pautan penerbitan.','CSV_FORMAT');const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(field);field='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}if(field||row.length){row.push(field);rows.push(row);}return rows;
 }
 function parseCsv(text,yearHint){
  const rows=parseRows(text),headers=(rows.shift()||[]).map(norm),required=['NAMA MURID','RUMAH SUKAN','NO K/P','KELAS','JANTINA','NAMA GURU KELAS','ID MURID','TAHUN','STATUS SEMAKAN','CATATAN','SEJARAH PERUBATAN'],ix=Object.fromEntries(required.map(h=>[h,headers.indexOf(h)]));
  if(required.some(h=>ix[h]<0))throw fail('Tajuk kolum CSV tidak lengkap: '+required.filter(h=>ix[h]<0).join(', '),'CSV_HEADERS');
  return rows.filter(r=>String(r[ix['NAMA MURID']]||'').trim()).map(r=>{const get=h=>String(r[ix[h]]||'').trim(),medical=get('SEJARAH PERUBATAN'),className=norm(get('KELAS')),year=String(get('TAHUN')||yearHint||(className.match(/[1-6]/)||[''])[0]);return{name:get('NAMA MURID'),house:norm(get('RUMAH SUKAN')),ic:get('NO K/P'),className,gender:norm(get('JANTINA')),teacher:get('NAMA GURU KELAS'),studentId:get('ID MURID'),year,status:get('STATUS SEMAKAN'),note:get('CATATAN'),medical,sick:!!medical&&!/^(TIADA|TIADA PENYAKIT|SIHAT|TIADA SEJARAH PERUBATAN|TIDAK ADA|TAK ADA|NONE|NIL|N\/A|NA|-|0)$/i.test(norm(medical)),match:get('RUMAH SUKAN')?'matched':'missing'};});
 }
 function validate(data){if(!data||!Array.isArray(data.students))throw fail('Format data murid tidak sah.','SHAPE');data.students=data.students.filter(s=>s&&s.name).map(s=>Object.assign({house:'',ic:'',className:'',gender:'',teacher:'',studentId:'',year:'',status:'',note:'',medical:'',sick:false,match:'missing'},s));return data;}
 function unwrap(text){let response;try{response=JSON.parse(text);}catch(e){throw fail('Apps Script belum dikemas kini. Gantikan Code.gs dan deploy New version.','API_VERSION');}if(response.apiVersion!==5)throw fail('Apps Script perlu dikemas kini kepada versi 5.','API_VERSION');if(!response.ok)throw fail(response.error||'Permintaan gagal.',response.code||'SERVER');return response.data;}
 async function post(action,payload){return unwrap(await textRequest(config().apiUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,payload})},30000));}
 async function publicList(){const urls=config().csvUrls||[];if(urls.length!==6)throw fail('Enam URL CSV belum dikonfigurasi.','CONFIG');const settled=await Promise.allSettled(urls.map((url,i)=>textRequest(url).then(text=>parseCsv(text,i+1)))),failed=settled.filter(r=>r.status==='rejected');if(failed.length)throw fail((6-failed.length)+' daripada 6 tab berjaya. Semak URL CSV yang gagal.','CSV_PARTIAL');const students=settled.flatMap(r=>r.value);students.forEach(s=>delete s.ic);return{students,admin:false,partial:false,source:'six-year-csv'};}
 async function request(action,payload={}){if(action==='list'&&!payload.token)return publicList();try{return await post(action,payload);}catch(error){if(typeof root.SKST_PRIVATE_BRIDGE==='function'&&['NETWORK','HTTP','TIMEOUT'].includes(error.code))return root.SKST_PRIVATE_BRIDGE(action,payload);throw error;}}
 root.SKST_DATA={request,parseCsv,validate,normalize:norm};
})(window);
