import {auth,db,cfg,$,esc,initializeApp,getAuth,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut,onAuthStateChanged,doc,getDoc,setDoc,updateDoc,deleteDoc,getDocs,collection,collectionGroup,writeBatch,addDoc,serverTimestamp} from "./firebase.js";
import {toast,konfirmasi,formDialog} from "./notif.js";
const ADMIN=['admin@lonely.web.id','admins@lonely.web.id'];
const GURU='guru@lonely.web.id'; // hanya boleh melihat Dashboard dan Hasil Ujian
const emailDari=id=>{id=id.trim().toLowerCase();return id.includes('@')?id:`${id}@lonely.web.id`;};

const LOGO='https://i.imgur.com/ztH8gA6.png'; // ganti dengan link imgur logo
document.querySelectorAll('img[alt="CBT"]').forEach(im=>{im.src=LOGO;im.addEventListener('error',()=>im.style.visibility='hidden');});

const S={exams:{},keys:{},users:[],peserta:[],kisi:[],set:{sekolah:'Online CBT',kkm:70,umum:''}};
const aktif=e=>e.aktif!==false;
const judul=k=>(S.exams[k]||{}).judul||k;
const kunci=k=>(S.keys[k]||{}).k||[];
const tgl=t=>t?t.toDate().toLocaleString('id-ID',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'-';
const nilai=p=>{const k=kunci(p.kode);return k.length?Math.round(k.filter((x,n)=>(p.jawab||{})[n]===x).length/k.length*100):0;};
const gagal=e=>toast('Gagal: '+(e.code||e.message));


const pesanAuth=e=>({'auth/invalid-credential':'ID atau sandi salah.','auth/invalid-login-credentials':'ID atau sandi salah.','auth/wrong-password':'ID atau sandi salah.','auth/user-not-found':'ID atau sandi salah.','auth/too-many-requests':'Terlalu banyak percobaan, tunggu beberapa menit.','auth/network-request-failed':'Koneksi bermasalah.','auth/operation-not-allowed':'Login Email/Password belum diaktifkan di Firebase.'}[e.code]||'Gagal masuk ('+(e.code||e.message)+').');
/* ---------- login ---------- */
$('masuk').addEventListener('click',()=>signInWithEmailAndPassword(auth,emailDari($('email').value),$('pass').value).catch(e=>{$('pesan').textContent=pesanAuth(e);}));
$('pass').addEventListener('keydown',e=>{if(e.key==='Enter')$('masuk').click();});
onAuthStateChanged(auth,async u=>{
  if(!u){$('login').hidden=false;$('app').hidden=true;return;}
  let ok=ADMIN.includes((u.email||'').toLowerCase()); if(!ok){try{ok=(await getDoc(doc(db,'admins',u.uid))).exists();}catch(e){}}
  const guru=!ok&&(u.email||'').toLowerCase()===GURU;
  if(!ok&&!guru){$('pesan').textContent='Akun '+u.email+' bukan admin.';await signOut(auth);return;}
  S.peran=guru?'guru':'admin';
  $('app').classList.toggle('peran-guru',guru);
  document.querySelector('.adm').textContent=guru?'Guru':'Admin';
  $('login').hidden=true;$('app').hidden=false;
  await muat();tampil('dashboard');
});
function banner(t){
  let b=$('galat');
  if(!b){b=document.createElement('div');b.id='galat';b.style.cssText='margin:10px 0;padding:12px;border-radius:12px;background:#7a1630;border:1px solid #ff8aa5;font-weight:700';document.querySelector('main').prepend(b);}
  b.textContent=t;b.hidden=!t;
}
// satu koleksi gagal dibaca TIDAK boleh membuat semua data tampak kosong
async function muat(){
  const nama=['ujian','kunci jawaban','peserta','hasil peserta','pengaturan','kisi-kisi'];
  const h=await Promise.allSettled([getDocs(collection(db,'exams')),getDocs(collection(db,'keys')),getDocs(collection(db,'users')),getDocs(collectionGroup(db,'peserta')),getDoc(doc(db,'pengaturan','umum')),getDocs(collection(db,'kisi'))]);
  const [e,k,u,p,s,kk]=h.map(x=>x.status==='fulfilled'?x.value:null);
  S.exams={};if(e)e.forEach(d=>S.exams[d.id]=d.data());
  S.keys={};if(k)k.forEach(d=>S.keys[d.id]=d.data());
  S.users=u?u.docs.map(d=>({uid:d.id,...d.data()})):[];
  S.peserta=p?p.docs.map(d=>({...d.data(),uid:d.id,kode:d.ref.parent.parent.id})):[];
  if(s&&s.exists())Object.assign(S.set,s.data());
  S.kisi=kk?kk.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>(b.dibuat?.toMillis?.()||0)-(a.dibuat?.toMillis?.()||0)):[];
  S.siap=!!(e&&k&&u&&p); // penulisan soal/ujian hanya boleh kalau data inti termuat lengkap
  const gg=h.map((x,i)=>x.status==='rejected'?nama[i]+' ('+(x.reason.code||x.reason.message)+')':'').filter(Boolean);
  banner(gg.length?'Sebagian data gagal dimuat: '+gg.join(', ')+'. Data di database TIDAK hilang. Biasanya karena rules Firestore belum versi terbaru: tempel firestore.rules terbaru, Publish, lalu muat ulang halaman.':'');
}

/* ---------- navigasi ---------- */
const R={kisi:rKisi,dashboard:rDash,soal:rSoal,ujian:rUjian,peserta:rPeserta,hasil:rHasil,set:rSet};
async function muatPeserta(){
  try{
    const p=await getDocs(collectionGroup(db,'peserta'));
    S.peserta=p.docs.map(x=>({...x.data(),uid:x.id,kode:x.ref.parent.parent.id}));
  }catch(e){gagal(e);}
}
function tampil(v){
  if(S.peran==='guru'&&!['dashboard','hasil'].includes(v))v='dashboard'; // guru: hanya dashboard & hasil
  S.view=v;
  document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-'+v));
  document.querySelectorAll('#menu [data-v]').forEach(x=>x.classList.toggle('on',x.dataset.v===v));
  $('side').classList.remove('buka');R[v]();window.scrollTo(0,0);
  // data dimuat sekali saat login; hasil peserta baru harus ditarik ulang tiap menu dibuka
  if(['dashboard','hasil','ujian'].includes(v)) muatPeserta().then(()=>{if(S.view===v)R[v]();});
}
$('menu').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b)tampil(b.dataset.v);});
$('keluar').addEventListener('click',()=>signOut(auth));
$('burger').addEventListener('click',()=>$('side').classList.toggle('buka'));
$('tutup').addEventListener('click',()=>$('side').classList.remove('buka'));

/* ---------- dashboard ---------- */
function rDash(){
  const kkm=+S.set.kkm||70,sel=S.peserta.filter(p=>p.selesai);
  const lulus=sel.length?Math.round(sel.filter(p=>nilai(p)>=kkm).length/sel.length*100):0;
  $('welcome').textContent=`Selamat datang di panel admin ${S.set.sekolah||'Online CBT'}!`;
  $('stats').innerHTML=[[S.users.length,'Total Peserta'],[Object.keys(S.exams).length,'Total Ujian'],[lulus+'%','Tingkat Kelulusan'],[Object.values(S.exams).filter(aktif).length,'Ujian Aktif']].map(([a,b])=>`<div class="st"><b>${a}</b><span>${b}</span></div>`).join('');
  const hari=[...Array(7)].map((_,n)=>{const d=new Date();d.setDate(d.getDate()-6+n);return d;});
  grafik(hari.map(d=>d.toLocaleDateString('id-ID',{weekday:'short'})),hari.map(d=>sel.filter(p=>p.selesai.toDate().toDateString()===d.toDateString()).length));
  const per={};S.peserta.forEach(p=>per[p.kode]=(per[p.kode]||0)+1);
  donat(Object.entries(per).sort((a,b)=>b[1]-a[1]).slice(0,5));
  const ev=[];S.peserta.forEach(p=>{if(p.mulai)ev.push([p.mulai,p,'mulai ujian']);if(p.selesai)ev.push([p.selesai,p,'menyelesaikan ujian']);});
  ev.sort((a,b)=>b[0].toMillis()-a[0].toMillis());
  $('aktv').innerHTML='<tr><th>Waktu</th><th>Aktivitas</th></tr>'+(ev.slice(0,6).map(([t,p,a])=>`<tr><td>${tgl(t)}</td><td>${esc(p.nama||'')} ${a} ${esc(judul(p.kode))}</td></tr>`).join('')||'<tr><td colspan="2">Belum ada aktivitas.</td></tr>');
  $('umum').textContent=S.set.umum||'Belum ada pengumuman. Isi lewat menu Pengaturan.';
  $('tgl').textContent=new Date().toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});
}
function grafik(lb,v){
  const m=Math.max(5,...v),W=540,H=180,x=i=>40+i*W/6,y=n=>14+H-n/m*H;
  const pt=v.map((n,i)=>[x(i),y(n)]),ln=pt.map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(' ');
  const gr=[0,.5,1].map(f=>`<line x1="40" x2="${40+W}" y1="${y(m*f)}" y2="${y(m*f)}" stroke="rgba(160,190,255,.25)"/><text x="32" y="${y(m*f)+4}" text-anchor="end" fill="#a9c0f0" font-size="11">${Math.round(m*f)}</text>`).join('');
  $('chart').innerHTML=`<svg viewBox="0 0 600 230" width="100%">${gr}<path d="${ln} L${x(6)} ${y(0)} L40 ${y(0)}Z" fill="rgba(47,123,255,.3)"/><path d="${ln}" fill="none" stroke="#5fb0ff" stroke-width="3"/>${pt.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="#fff"/>`).join('')}${lb.map((t,i)=>`<text x="${x(i)}" y="222" text-anchor="middle" fill="#a9c0f0" font-size="12">${t}</text>`).join('')}</svg>`;
}
function donat(a){
  const tot=S.peserta.length,C=['#1f6bff','#7a55ff','#22c8e6','#ffc247','#ff5ca8'],r=60,L=2*Math.PI*r;
  if(!tot){$('donut').innerHTML='<p>Belum ada data peserta.</p>';return;}
  let off=0;
  const seg=a.map(([k,n],i)=>{const f=n/tot*L,s=`<circle r="${r}" cx="80" cy="80" fill="none" stroke="${C[i]}" stroke-width="22" stroke-dasharray="${f} ${L-f}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"/>`;off+=f;return s;}).join('');
  $('donut').innerHTML=`<svg viewBox="0 0 160 160" width="150" height="150">${seg}<text x="80" y="86" text-anchor="middle" fill="#fff" font-size="20" font-weight="800">${Math.round(a[0][1]/tot*100)}%</text></svg><ul>${a.map(([k,n],i)=>`<li><i style="display:inline-block;width:11px;height:11px;border-radius:50%;background:${C[i]};margin-right:8px"></i>${esc(judul(k))} <b>${Math.round(n/tot*100)}%</b></li>`).join('')}</ul>`;
}

/* ---------- kelola soal ---------- */
let eIdx=-1,eImg='';
const G={};
const amanUrl=u=>/^https?:\/\//i.test(u)||/^[\w\-./%]+$/.test(u);
async function srcAdmin(r){
  if(!r.startsWith('fs:'))return amanUrl(r)?r:'';
  const id=r.slice(3);
  if(!G[id])G[id]=(await getDoc(doc(db,'gambar',id))).data().data;
  return G[id];
}
// kecilkan foto (maks 900px, JPEG) supaya muat di Firestore
function kecil(file){
  return new Promise((ok,no)=>{
    const u=URL.createObjectURL(file),im=new Image();
    im.onerror=()=>no(new Error('File bukan gambar yang bisa dibaca.'));
    im.onload=()=>{
      for(const [m,q] of [[900,.72],[700,.55],[500,.45]]){
        const r=Math.min(1,m/Math.max(im.width,im.height)),c=document.createElement('canvas');
        c.width=Math.round(im.width*r);c.height=Math.round(im.height*r);
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
        const t=c.toDataURL('image/jpeg',q);
        if(t.length<800000){URL.revokeObjectURL(u);return ok(t);}
      }
      no(new Error('Gambar terlalu besar, kecilkan dulu.'));
    };
    im.src=u;
  });
}
async function previewGambar(){
  const p=$('ks-prev'),f=$('ks-file').files[0],u=$('ks-imgurl').value.trim();
  let src='';
  try{src=f?URL.createObjectURL(f):(u&&amanUrl(u)?u:(eImg.startsWith('fs:')?await srcAdmin(eImg):''));}catch(e){}
  p.innerHTML=src?'<img class="gprev" alt=""><button type="button" class="btn bahaya kecil" id="ks-hpsimg">Hapus gambar</button>':'';
  if(src)p.querySelector('img').src=src;
}
$('ks-file').addEventListener('change',previewGambar);
$('ks-imgurl').addEventListener('input',()=>{eImg='';previewGambar();});
$('ks-prev').addEventListener('click',e=>{if(e.target.id==='ks-hpsimg'){eImg='';$('ks-file').value='';$('ks-imgurl').value='';previewGambar();}});
const opsiUjian=()=>Object.entries(S.exams).map(([k,e])=>`<option value="${esc(k)}">${esc(e.judul||k)} (${esc(k)})</option>`).join('')||'<option value="">Belum ada ujian</option>';
function rSoal(){const s=$('ks-ujian'),c=s.value;s.innerHTML=opsiUjian();if(S.exams[c])s.value=c;formSoal(false);daftarSoal();}
function daftarSoal(){
  const kode=$('ks-ujian').value,e=S.exams[kode],k=kunci(kode);
  $('ks-list').innerHTML=!e?'<p>Buat ujian dulu di menu Kelola Ujian.</p>':(e.soal.map((s,n)=>`<div class="sk"><b>${n+1}. ${esc(s.q)}</b>${s.img?`<img class="gth" data-g="${esc(s.img)}" alt="">`:''}${s.o.map((o,j)=>`<div class="o ${k[n]===j?'k':''}">${'ABCDE'[j]}. ${esc(o)}</div>`).join('')}<div class="baris"><button class="btn sek kecil" data-a="edit" data-i="${n}">Edit</button><button class="btn bahaya kecil" data-a="hapus" data-i="${n}">Hapus</button></div></div>`).join('')||'<p>Belum ada soal. Tambah soal atau impor teks.</p>');
  document.querySelectorAll('#ks-list img[data-g]').forEach(im=>srcAdmin(im.dataset.g).then(u=>{if(u)im.src=u;}).catch(()=>{}));
}
function formSoal(buka,n=-1){
  eIdx=n;$('ks-form').hidden=!buka;if(!buka)return;
  const kode=$('ks-ujian').value,s=n>=0?S.exams[kode].soal[n]:{q:'',o:[]};
  $('ks-q').value=s.q;document.querySelectorAll('.opt').forEach((x,j)=>x.value=s.o[j]||'');
  $('ks-k').value=n>=0?kunci(kode)[n]:0;eImg=s.img||'';$('ks-file').value='';$('ks-imgurl').value=eImg.startsWith('fs:')?'':eImg;previewGambar();$('ks-q').focus();
}
async function tulisSoal(kode,soal,k){
  if(!S.siap)throw new Error('Data belum lengkap dimuat. Muat ulang halaman dulu.');
  const b=writeBatch(db);b.update(doc(db,'exams',kode),{soal});b.set(doc(db,'keys',kode),{k});
  await b.commit();S.exams[kode].soal=soal;S.keys[kode]={k};
}
$('ks-ujian').addEventListener('change',()=>{formSoal(false);daftarSoal();});
$('ks-tambah').addEventListener('click',()=>{if(!$('ks-ujian').value)return toast('Buat ujian dulu.');formSoal(true);});
$('ks-batal').addEventListener('click',()=>formSoal(false));
$('ks-impbtn').addEventListener('click',()=>{$('ks-imp').hidden=!$('ks-imp').hidden;});
$('ks-simpan').addEventListener('click',async()=>{
  const kode=$('ks-ujian').value,q=$('ks-q').value.trim(),ops=[...document.querySelectorAll('.opt')].map(x=>x.value.trim()),kn=+$('ks-k').value;
  if(!q||ops.slice(0,4).some(x=>!x)||!ops[kn])return toast('Isi soal, opsi A-D, dan pastikan opsi kunci terisi.');
  const soal=[...S.exams[kode].soal],k=[...kunci(kode)],item={q,o:ops.filter(Boolean)};
  const lama=eIdx>=0?(soal[eIdx].img||''):'';
  $('ks-simpan').disabled=true;
  try{
    let img=eImg;
    const f=$('ks-file').files[0],url=$('ks-imgurl').value.trim();
    if(f){toast('Mengunggah gambar...');const data=await kecil(f);img='fs:'+(await addDoc(collection(db,'gambar'),{data,dibuat:serverTimestamp()})).id;}
    else if(url){if(!amanUrl(url)){$('ks-simpan').disabled=false;return toast('Link gambar tidak valid.');}img=url;}
    if(img)item.img=img;
    if(eIdx>=0){soal[eIdx]=item;k[eIdx]=kn;}else{soal.push(item);k.push(kn);}
    await tulisSoal(kode,soal,k);
    if(lama.startsWith('fs:')&&lama!==img)deleteDoc(doc(db,'gambar',lama.slice(3))).catch(()=>{});
    formSoal(false);daftarSoal();toast('Soal tersimpan.');
  }catch(e){gagal(e);}
  $('ks-simpan').disabled=false;
});
$('ks-list').addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const n=+b.dataset.i,kode=$('ks-ujian').value;
  if(b.dataset.a==='edit')return formSoal(true,n);
  if(!await konfirmasi({judul:'Hapus soal?',pesan:`Soal nomor ${n+1} akan dihapus permanen.`,ya:'Hapus',jenis:'bahaya'}))return;
  const lama=S.exams[kode].soal[n].img||'';
  try{await tulisSoal(kode,S.exams[kode].soal.filter((_,j)=>j!==n),kunci(kode).filter((_,j)=>j!==n));if(lama.startsWith('fs:'))deleteDoc(doc(db,'gambar',lama.slice(3))).catch(()=>{});daftarSoal();toast('Soal dihapus.');}catch(err){gagal(err);}
});
$('ks-impok').addEventListener('click',async()=>{
  const kode=$('ks-ujian').value;if(!kode)return toast('Pilih ujian dulu.');
  try{
    const soal=[...S.exams[kode].soal],k=[...kunci(kode)];
    $('ks-imptxt').value.trim().split(/\n\s*\n/).forEach((blok,n)=>{
      const [q,...o]=blok.split('\n').map(x=>x.trim()),b=o.findIndex(x=>x.startsWith('*'));
      if(!q||o.length<4||o.length>5||b<0)throw new Error(`Blok ${n+1}: harus ada soal, 4-5 opsi, dan satu tanda *`);
      soal.push({q,o:o.map(x=>x.replace(/^\*/,'').trim())});k.push(b);
    });
    await tulisSoal(kode,soal,k);$('ks-imptxt').value='';$('ks-imp').hidden=true;daftarSoal();toast('Soal diimpor.');
  }catch(e){toast(e.message);}
});

/* ---------- kelola ujian ---------- */
function rUjian(){
  $('ku-list').innerHTML=Object.entries(S.exams).map(([k,e])=>{
    const n=S.peserta.filter(p=>p.kode===k&&p.selesai).length;
    return `<div class="kt"><b>${esc(e.judul||k)}</b> <small>Kode ${esc(k)} • ${e.durasi} menit • ${e.soal.length} soal • ${n} selesai</small><div class="baris"><label class="sw"><input type="checkbox" data-a="aktif" data-k="${esc(k)}" ${aktif(e)?'checked':''}><i></i></label><span>${aktif(e)?'Aktif':'Nonaktif'}</span><label class="sw"><input type="checkbox" data-a="acak" data-k="${esc(k)}" ${e.acak!==false?'checked':''}><i></i></label><span>Acak</span><button class="btn sek kecil" data-a="edit" data-k="${esc(k)}">Edit</button><button class="btn bahaya kecil" data-a="hapus" data-k="${esc(k)}">Hapus</button></div></div>`;
  }).join('')||'<p>Belum ada ujian.</p>';
}
$('ku-buat').addEventListener('click',async()=>{
  const k=$('ku-kode').value.trim().toUpperCase(),j=$('ku-judul').value.trim(),d=+$('ku-durasi').value;
  if(!/^[A-Z0-9]+$/.test(k)||!j||!(d>0))return toast('Isi kode (huruf/angka), nama mata pelajaran, dan durasi.');
  if(!S.siap)return toast('Data belum lengkap dimuat, muat ulang halaman dulu.');
  try{ if(S.exams[k]||(await getDoc(doc(db,'exams',k))).exists())return toast('Kode sudah dipakai.'); }catch(e){return gagal(e);}
  try{
    const b=writeBatch(db);
    b.set(doc(db,'exams',k),{judul:j,durasi:d,aktif:false,soal:[]});b.set(doc(db,'keys',k),{k:[]});b.set(doc(db,'daftar',k),{judul:j,aktif:false});
    await b.commit();S.exams[k]={judul:j,durasi:d,aktif:false,soal:[]};S.keys[k]={k:[]};
    ['ku-kode','ku-judul','ku-durasi'].forEach(x=>$(x).value='');rUjian();toast('Ujian dibuat. Tambahkan soal, lalu aktifkan.');
  }catch(e){gagal(e);}
});
$('ku-list').addEventListener('change',async e=>{
  const ac=e.target.closest('[data-a="acak"]');
  if(ac){try{await updateDoc(doc(db,'exams',ac.dataset.k),{acak:ac.checked});S.exams[ac.dataset.k].acak=ac.checked;toast(ac.checked?'Soal diacak per peserta.':'Soal tidak diacak.');}catch(err){ac.checked=!ac.checked;gagal(err);}return;}
  const c=e.target.closest('[data-a="aktif"]');if(!c)return;const k=c.dataset.k;
  if(c.checked&&!S.exams[k].soal.length){c.checked=false;return toast('Tambahkan soal dulu sebelum mengaktifkan ujian.');}
  try{
    const b=writeBatch(db);b.update(doc(db,'exams',k),{aktif:c.checked});b.set(doc(db,'daftar',k),{judul:judul(k),aktif:c.checked},{merge:true});
    await b.commit();S.exams[k].aktif=c.checked;rUjian();
  }catch(err){c.checked=!c.checked;gagal(err);}
});
$('ku-list').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-a]');if(!b)return;const k=b.dataset.k,x=S.exams[k];
  try{
    if(b.dataset.a==='edit'){
      const f=await formDialog({judul:'Edit ujian',field:[{nama:'j',label:'Nama mata pelajaran',nilai:x.judul},{nama:'d',label:'Durasi (menit)',nilai:x.durasi,tipe:'number'}]});
      if(!f)return;
      const j=f.j.trim(),d=+f.d;
      if(!j||!(d>0))return toast('Isi nama dan durasi dengan benar.');
      const bt=writeBatch(db);bt.update(doc(db,'exams',k),{judul:j,durasi:d});bt.set(doc(db,'daftar',k),{judul:j},{merge:true});await bt.commit();
      x.judul=j;x.durasi=d;rUjian();toast('Ujian diperbarui.');
    }else{
      if(!await konfirmasi({judul:'Hapus ujian?',pesan:`Ujian ${k} beserta soal dan semua hasil pesertanya akan dihapus permanen.`,ya:'Hapus',jenis:'bahaya'}))return;
      const refs=[doc(db,'exams',k),doc(db,'keys',k),doc(db,'daftar',k),...x.soal.filter(s=>(s.img||'').startsWith('fs:')).map(s=>doc(db,'gambar',s.img.slice(3))),...S.peserta.filter(p=>p.kode===k).map(p=>doc(db,'exams',k,'peserta',p.uid))];
      for(let i=0;i<refs.length;i+=400){const bt=writeBatch(db);refs.slice(i,i+400).forEach(r=>bt.delete(r));await bt.commit();}
      delete S.exams[k];delete S.keys[k];S.peserta=S.peserta.filter(p=>p.kode!==k);rUjian();toast('Ujian dihapus.');
    }
  }catch(err){gagal(err);}
});

/* ---------- peserta ---------- */
let sa;const secAuth=()=>sa||(sa=getAuth(initializeApp(cfg,'sec'))); // app kedua, supaya login admin tidak terlempar
function rPeserta(){
  const q=$('cari').value.trim().toLowerCase();
  const l=S.users.filter(u=>[u.id,u.nama,u.kelas].join(' ').toLowerCase().includes(q)).sort((a,b)=>(a.nama||'').localeCompare(b.nama||''));
  $('tp').innerHTML='<tr><th>ID</th><th>Nama</th><th>Kelas</th><th></th></tr>'+(l.map(u=>`<tr><td>${esc(u.id||'')}</td><td>${esc(u.nama||'')}</td><td>${esc(u.kelas||'')}</td><td><button class="btn sek kecil" data-a="edit" data-u="${esc(u.uid)}">Edit</button> <button class="btn bahaya kecil" data-a="hapus" data-u="${esc(u.uid)}">Hapus</button></td></tr>`).join('')||'<tr><td colspan="4">Belum ada peserta.</td></tr>');
}
$('cari').addEventListener('input',rPeserta);
$('tp').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-a]');if(!b)return;const u=S.users.find(x=>x.uid===b.dataset.u);
  try{
    if(b.dataset.a==='edit'){
      const f=await formDialog({judul:'Edit peserta',field:[{nama:'nama',label:'Nama',nilai:u.nama},{nama:'kelas',label:'Kelas',nilai:u.kelas}]});
      if(!f)return;
      const nama=f.nama.trim(),kelas=f.kelas.trim();
      if(!nama||!kelas)return toast('Nama dan kelas tidak boleh kosong.');
      await updateDoc(doc(db,'users',u.uid),{nama,kelas});u.nama=nama;u.kelas=kelas;
    }else{
      if(!await konfirmasi({judul:'Hapus peserta?',pesan:`${u.nama} tidak akan bisa lagi mengikuti ujian.`,ya:'Hapus',jenis:'bahaya'}))return;
      await deleteDoc(doc(db,'users',u.uid));S.users=S.users.filter(x=>x!==u);
    }
    rPeserta();toast('Tersimpan.');
  }catch(err){gagal(err);}
});
$('buatakun').addEventListener('click',async()=>{
  const hasil=[];
  for(const [n,baris] of $('akun').value.split('\n').map(x=>x.trim()).filter(Boolean).entries()){
    const [id,pw,nama,kelas]=baris.split(',').map(x=>x.trim());
    try{
      if(!/^[A-Za-z0-9]+$/.test(id||'')||!pw||pw.length<6||!nama||!kelas)throw new Error('format salah / sandi kurang dari 6');
      const c=await createUserWithEmailAndPassword(secAuth(),emailDari(id),pw);
      await setDoc(doc(db,'users',c.user.uid),{id,nama,kelas});
      await signOut(secAuth());
      S.users.push({uid:c.user.uid,id,nama,kelas});hasil.push(`${id}: berhasil`);
    }catch(e){hasil.push(`Baris ${n+1} (${id||'?'}): ${e.code==='auth/email-already-in-use'?'ID sudah dipakai':e.message}`);}
  }
  $('hasilakun').textContent=hasil.join('\n');rPeserta();
});

/* ---------- hasil ujian ---------- */
function rHasil(){
  const sel=$('hu-ujian'),c=sel.value;sel.innerHTML=opsiUjian();if(S.exams[c])sel.value=c;
  const kode=sel.value,kkm=+S.set.kkm||70,k=kunci(kode);
  const l=S.peserta.filter(p=>p.kode===kode).map(p=>({...p,n:nilai(p),sl:!!p.selesai})).sort((a,b)=>b.n-a.n);
  const sl=l.filter(p=>p.sl),ns=sl.map(p=>p.n);
  $('hu-rekap').innerHTML=[[sl.length+'/'+l.length,'Selesai / Mulai'],[ns.length?Math.round(ns.reduce((a,b)=>a+b,0)/ns.length):0,'Rata-rata'],[ns.length?Math.max(...ns):0,'Tertinggi'],[ns.length?Math.min(...ns):0,'Terendah'],[sl.filter(p=>p.n>=kkm).length,'Lulus (KKM '+kkm+')']].map(([a,b])=>`<div class="st"><b>${a}</b><span>${b}</span></div>`).join('');
  $('th').innerHTML='<tr><th>ID</th><th>Nama</th><th>Kelas</th><th>Nilai</th><th>Benar</th><th>Status</th><th></th></tr>'+(l.map(p=>`<tr><td>${esc(p.id||'')}</td><td>${esc(p.nama||'')}</td><td>${esc(p.kelas||'')}</td><td><b>${p.sl?p.n:'-'}</b></td><td>${p.sl?k.filter((x,i)=>(p.jawab||{})[i]===x).length+'/'+k.length:'-'}</td><td>${!p.sl?'Mengerjakan':p.n>=kkm?'Lulus':'Tidak lulus'}${p.otomatis?' (waktu habis)':''}</td><td>${S.peran==='guru'?'':`<button class="btn bahaya kecil" data-u="${esc(p.uid)}">Reset</button>`}</td></tr>`).join('')||'<tr><td colspan="7">Belum ada peserta.</td></tr>');
}
$('hu-ujian').addEventListener('change',rHasil);
$('segar').addEventListener('click',async()=>{toast('Memuat hasil terbaru...');await muatPeserta();rHasil();toast('Data diperbarui.');});
$('th').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-u]');if(!b)return;const kode=$('hu-ujian').value;
  if(!await konfirmasi({judul:'Reset hasil peserta?',pesan:'Jawaban dan nilainya dihapus, peserta bisa mengerjakan dari awal.',ya:'Reset',jenis:'bahaya'}))return;
  try{await deleteDoc(doc(db,'exams',kode,'peserta',b.dataset.u));S.peserta=S.peserta.filter(p=>!(p.kode===kode&&p.uid===b.dataset.u));rHasil();toast('Hasil direset.');}catch(err){gagal(err);}
});
$('csv').addEventListener('click',()=>{
  const kode=$('hu-ujian').value,kkm=+S.set.kkm||70,c=s=>`"${String(s??'').replace(/"/g,'""')}"`;
  const rows=[['ID','Nama','Kelas','Nilai','Status']].concat(S.peserta.filter(p=>p.kode===kode).map(p=>[p.id,p.nama,p.kelas,p.selesai?nilai(p):'',!p.selesai?'Mengerjakan':nilai(p)>=kkm?'Lulus':'Tidak lulus']));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(c).join(',')).join('\n')],{type:'text/csv'}));a.download=`hasil-${kode}.csv`;a.click();
});

/* ---------- pengaturan ---------- */
function rSet(){muatTtd();$('p-sekolah').value=S.set.sekolah||'';$('p-kkm').value=S.set.kkm;$('p-umum').value=S.set.umum||'';}
$('p-simpan').addEventListener('click',async()=>{
  const v={sekolah:$('p-sekolah').value.trim()||'Online CBT',kkm:Math.min(100,Math.max(0,+$('p-kkm').value||70)),umum:$('p-umum').value.trim()};
  try{await setDoc(doc(db,'pengaturan','umum'),v);Object.assign(S.set,v);toast('Pengaturan tersimpan.');}catch(e){gagal(e);}
});

/* ---------- kisi-kisi ---------- */
function rKisi(){
  $('kk-list').innerHTML=S.kisi.map(k=>`<div class="kt"><b>${esc(k.judul)}</b> <small>${esc(k.mapel||'Umum')}</small><div class="pre">${esc(k.url)}</div><div class="baris"><button class="btn bahaya kecil" data-id="${esc(k.id)}">Hapus</button></div></div>`).join('')||'<p>Belum ada kisi-kisi.</p>';
}
$('kk-tambah').addEventListener('click',async()=>{
  const judul=$('kk-judul').value.trim(),mapel=$('kk-mapel').value.trim(),url=$('kk-url').value.trim();
  if(!judul||!url)return toast('Isi judul dan link file.');
  if(!/^https?:\/\//i.test(url)&&!/^[\w\-./%]+$/.test(url))return toast('Link tidak valid. Pakai https://... atau nama file tanpa spasi, mis. kisi/matematika.zip');
  try{
    const r=await addDoc(collection(db,'kisi'),{judul,mapel,url,dibuat:serverTimestamp()});
    S.kisi.unshift({id:r.id,judul,mapel,url});['kk-judul','kk-mapel','kk-url'].forEach(x=>$(x).value='');rKisi();toast('Kisi-kisi ditambahkan.');
  }catch(e){gagal(e);}
});
$('kk-list').addEventListener('click',async e=>{
  const b=e.target.closest('button[data-id]');if(!b)return;
  if(!await konfirmasi({judul:'Hapus kisi-kisi?',pesan:'Dihapus dari daftar saja, file di GitHub tidak ikut terhapus.',ya:'Hapus',jenis:'bahaya'}))return;
  try{await deleteDoc(doc(db,'kisi',b.dataset.id));S.kisi=S.kisi.filter(k=>k.id!==b.dataset.id);rKisi();toast('Dihapus.');}catch(err){gagal(err);}
});

/* ---------- tanda tangan sertifikat ---------- */
const kv=$('ttd-kanvas'),cx=kv.getContext('2d');
let gambar=false,adaGoresan=false,bb=null;
cx.lineWidth=5;cx.lineCap='round';cx.lineJoin='round';cx.strokeStyle='#0a1a66';
const titik=e=>{const r=kv.getBoundingClientRect();return [(e.clientX-r.left)*kv.width/r.width,(e.clientY-r.top)*kv.height/r.height];};
const tandai=(x,y)=>{bb=bb?[Math.min(bb[0],x),Math.min(bb[1],y),Math.max(bb[2],x),Math.max(bb[3],y)]:[x,y,x,y];};
kv.addEventListener('pointerdown',e=>{
  gambar=true;adaGoresan=true;kv.setPointerCapture(e.pointerId);
  const [x,y]=titik(e);cx.beginPath();cx.moveTo(x,y);cx.lineTo(x+.1,y+.1);cx.stroke();cx.beginPath();cx.moveTo(x,y);tandai(x,y);e.preventDefault();
});
kv.addEventListener('pointermove',e=>{
  if(!gambar)return;const [x,y]=titik(e);cx.lineTo(x,y);cx.stroke();cx.beginPath();cx.moveTo(x,y);tandai(x,y);
});
['pointerup','pointercancel'].forEach(t=>kv.addEventListener(t,()=>{gambar=false;}));
function bersihkan(){cx.clearRect(0,0,kv.width,kv.height);adaGoresan=false;bb=null;}
$('ttd-hapus').addEventListener('click',bersihkan);
function tampilTtd(d){
  $('ttd-saat').innerHTML=d?'<img alt="Tanda tangan">':'<p>Belum ada tanda tangan tersimpan.</p>';
  if(d)$('ttd-saat').firstChild.src=d;
  $('ttd-lepas').hidden=!d;
}
async function muatTtd(){try{const s=await getDoc(doc(db,'sertifikat','umum'));tampilTtd(s.exists()?(s.data().ttd||''):'');}catch(e){tampilTtd('');}}
async function simpanTtd(d){
  try{await setDoc(doc(db,'sertifikat','umum'),{ttd:d,diperbarui:serverTimestamp()});tampilTtd(d);toast('Tanda tangan tersimpan.');}catch(e){gagal(e);}
}
$('ttd-simpan').addEventListener('click',()=>{
  if(!adaGoresan||!bb)return toast('Gambar tanda tangan dulu di kotak.');
  const p=12,x0=Math.max(0,bb[0]-p),y0=Math.max(0,bb[1]-p),w=Math.min(kv.width,bb[2]+p)-x0,h=Math.min(kv.height,bb[3]+p)-y0;
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(kv,x0,y0,w,h,0,0,w,h);
  simpanTtd(c.toDataURL('image/png'));bersihkan();
});
$('ttd-file').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f)return;
  const u=URL.createObjectURL(f),im=new Image();
  im.onerror=()=>toast('File bukan gambar yang bisa dibaca.');
  im.onload=()=>{
    let lebar=700,d;
    do{const r=Math.min(1,lebar/im.width),c=document.createElement('canvas');c.width=Math.round(im.width*r);c.height=Math.round(im.height*r);c.getContext('2d').drawImage(im,0,0,c.width,c.height);d=c.toDataURL('image/png');lebar-=150;}while(d.length>700000&&lebar>150);
    URL.revokeObjectURL(u);
    if(d.length>700000)return toast('Gambar terlalu besar, kecilkan dulu.');
    simpanTtd(d);e.target.value='';
  };
  im.src=u;
});
$('ttd-lepas').addEventListener('click',async()=>{
  if(!await konfirmasi({judul:'Hapus tanda tangan?',pesan:'Sertifikat peserta tidak akan memuat tanda tangan.',ya:'Hapus',jenis:'bahaya'}))return;
  try{await setDoc(doc(db,'sertifikat','umum'),{ttd:'',diperbarui:serverTimestamp()});tampilTtd('');toast('Tanda tangan dihapus.');}catch(e){gagal(e);}
});
