import {auth,db,$,esc,signInWithEmailAndPassword,doc,getDoc,getDocs,collection,setDoc,updateDoc,serverTimestamp} from "./firebase.js";
const ADMIN='admin@lonely.web.id';
const emailDari=id=>{id=id.trim().toLowerCase();return id.includes('@')?id:`${id}@lonely.web.id`;};
const pesanAuth=e=>({'auth/invalid-credential':'ID atau sandi salah.','auth/invalid-login-credentials':'ID atau sandi salah.','auth/wrong-password':'ID atau sandi salah.','auth/user-not-found':'ID atau sandi salah.','auth/too-many-requests':'Terlalu banyak percobaan, tunggu beberapa menit.','auth/network-request-failed':'Koneksi bermasalah.','auth/operation-not-allowed':'Login Email/Password belum diaktifkan di Firebase.'}[e.code]||'Gagal masuk ('+(e.code||e.message)+').');
let ujian, ref, jawab={}, ragu={}, i=0, habis, tik, namaPeserta='';

// logo imgur gagal dimuat -> pakai teks
$('logo').addEventListener('error',()=>{$('logo').hidden=true;$('logoteks').hidden=false;});
$('logoU').addEventListener('error',()=>{$('logoU').hidden=true;$('logoUteks').hidden=false;});
$('mata').addEventListener('click',()=>{
  const t=$('pass').type==='password';
  $('pass').type=t?'text':'password'; $('mata').classList.toggle('tampil',t);
});
['uid','pass'].forEach(x=>$(x).addEventListener('keydown',e=>{if(e.key==='Enter')$('mulai').click();}));

// daftar mata pelajaran (koleksi publik "daftar", isinya cuma judul)
(async()=>{
  try{
    const s=await getDocs(collection(db,'daftar')), ds=s.docs.filter(d=>d.data().aktif!==false);
    $('kode').innerHTML='<option value="" disabled selected>Pilih mata pelajaran</option>'+
      ds.map(d=>`<option value="${esc(d.id)}">${esc(d.data().judul||d.id)}</option>`).join('');
    if(!ds.length) $('kode').innerHTML='<option value="" disabled selected>Belum ada ujian</option>';
  }catch(e){ $('kode').innerHTML='<option value="" disabled selected>Gagal memuat daftar</option>'; }
})();

$('mulai').addEventListener('click', async () => {
  const id=$('uid').value.trim(), pw=$('pass').value, kode=$('kode').value;
  if(!id||!pw||!kode) return $('pesan').textContent='Isi ID, sandi, dan pilih mata pelajaran.';
  $('mulai').disabled=true; $('pesan').textContent='Memuat...';
  try{
    let user;
    try{ user=(await signInWithEmailAndPassword(auth,emailDari(id),pw)).user; }
    catch(e){ $('pesan').textContent=pesanAuth(e); $('mulai').disabled=false; return; }
    const prof=await getDoc(doc(db,'users',user.uid));
    if(!prof.exists()){ $('pesan').textContent='Akun ini bukan peserta.'; $('mulai').disabled=false; return; }
    const {nama,kelas}=prof.data(); namaPeserta=nama;
    const u=await getDoc(doc(db,'exams',kode));
    if(!u.exists()) throw 0;
    ujian=u.data();
    ref=doc(db,'exams',kode,'peserta',user.uid);
    let p=await getDoc(ref);
    if(!p.exists()) await setDoc(ref,{id,nama,kelas,jawab:{},mulai:serverTimestamp(),selesai:null});
    else if(p.data().selesai) return tamat();
    // ping = jam server, biar jam HP yang ngaco tidak berpengaruh
    try{ await updateDoc(ref,{ping:serverTimestamp()}); }catch(e){ if(e.code==='permission-denied') return tamat(); throw e; }
    const d=(await getDoc(ref)).data();
    jawab=d.jawab; ragu=d.ragu||{};
    habis=Date.now()+ujian.durasi*60000-(d.ping.toMillis()-d.mulai.toMillis());
    $('masuk').hidden=true; $('ujian').hidden=false;
    isiHeader(); render(); waktu(); tik=setInterval(waktu,1000);
  }catch(e){
    console.error(e);
    $('pesan').textContent='Gagal masuk. Cek koneksi dan coba lagi.';
    $('mulai').disabled=false;
  }
});

function isiHeader(){
  $('hai').textContent=`Halo, ${namaPeserta}`;
  $('mapel').textContent=$('mapelM').textContent=ujian.judul||'';
  $('logoU').src=$('logo').getAttribute('src');
}
function render(){
  const s=ujian.soal[i], N=ujian.soal.length, t=Object.keys(jawab).length;
  $('no').textContent=i+1;
  $('soal').textContent=s.q;
  $('opsi').innerHTML=s.o.map((o,n)=>`<button class="opsi ${jawab[i]===n?'on':''}" data-n="${n}"><b>${'ABCDE'[n]}</b><span>${esc(o)}</span></button>`).join('');
  $('nomor').innerHTML=ujian.soal.map((_,n)=>`<button data-i="${n}" class="${n===i?'kini ':''}${n in ragu?'ragu':n in jawab?'isi':''}">${n+1}</button>`).join('');
  $('prog').textContent=`${t} / ${N} soal`;
  $('barisi').style.width=`${t/N*100}%`;
  $('badgeRagu').hidden=!(i in ragu);
  $('ragu').classList.toggle('aktif',i in ragu);
  $('prev').disabled=i===0;
  $('nextTeks').textContent=i===N-1?'Selesai Ujian':'Selanjutnya';
}
function pindah(n){i=n;render();window.scrollTo({top:0,behavior:'smooth'});}
function simpan(){
  $('status').textContent='Menyimpan...';
  updateDoc(ref,{jawab:{...jawab},ragu:{...ragu}})
    .then(()=>$('status').textContent='Tersimpan')
    .catch(()=>$('status').textContent='Gagal menyimpan, cek koneksi.');
}
$('opsi').addEventListener('click',e=>{const b=e.target.closest('[data-n]'); if(!b)return; jawab[i]=+b.dataset.n; render(); simpan();});
$('nomor').addEventListener('click',e=>{const b=e.target.closest('[data-i]'); if(b) pindah(+b.dataset.i);});
$('prev').addEventListener('click',()=>pindah(i-1));
$('next').addEventListener('click',()=>{ i===ujian.soal.length-1 ? tanya() : pindah(i+1); });
$('ragu').addEventListener('click',()=>{ if(i in ragu) delete ragu[i]; else ragu[i]=true; render(); simpan(); });
$('selesaiBtn').addEventListener('click',tanya);
function tanya(){
  const kosong=ujian.soal.length-Object.keys(jawab).length, r=Object.keys(ragu).length;
  const info=[kosong&&`${kosong} soal belum dijawab`,r&&`${r} soal masih ragu-ragu`].filter(Boolean).join(' dan ');
  if(confirm(`${info?info+'. ':''}Selesaikan ujian sekarang?`)) kirim();
}
async function kirim(){
  try{ await updateDoc(ref,{jawab,ragu,selesai:serverTimestamp()}); tamat(); }
  catch(e){ $('status').textContent='Gagal mengumpulkan. Coba lagi.'; }
}
function waktu(){
  const t=Math.max(0,Math.round((habis-Date.now())/1000)), p=x=>String(x).padStart(2,'0');
  $('timer').textContent=`${p(Math.floor(t/3600))}:${p(Math.floor(t%3600/60))}:${p(t%60)}`;
  $('timer').classList.toggle('kritis',t<300);
  if(!t){clearInterval(tik); kirim();}
}
function tamat(){clearInterval(tik); $('masuk').hidden=$('ujian').hidden=true; $('selesai').hidden=false;}
