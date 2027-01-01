import {auth,db,$,esc,signInWithEmailAndPassword,signOut,doc,getDoc,getDocs,collection,setDoc,updateDoc,serverTimestamp} from "./firebase.js";
import {toast,konfirmasi,tutupDialog} from "./notif.js";
import {unduhSertifikat} from "./sertifikat.js";
const ADMIN='admin@lonely.web.id';
const emailDari=id=>{id=id.trim().toLowerCase();return id.includes('@')?id:`${id}@lonely.web.id`;};
const pesanAuth=e=>({'auth/invalid-credential':'ID atau sandi salah.','auth/invalid-login-credentials':'ID atau sandi salah.','auth/wrong-password':'ID atau sandi salah.','auth/user-not-found':'ID atau sandi salah.','auth/too-many-requests':'Terlalu banyak percobaan, tunggu beberapa menit.','auth/network-request-failed':'Koneksi bermasalah.','auth/operation-not-allowed':'Login Email/Password belum diaktifkan di Firebase.'}[e.code]||'Gagal masuk ('+(e.code||e.message)+').');
// acak tetap per peserta: seed dari uid+kode, jadi sama di semua perangkat; jawaban disimpan pakai nomor ASLI
function seedDari(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function kocok(n,rnd){const a=[...Array(n).keys()];for(let k=n-1;k>0;k--){const j=Math.floor(rnd()*(k+1));[a[k],a[j]]=[a[j],a[k]];}return a;}
const G={}, aman=u=>/^https?:\/\//i.test(u)||/^[\w\-./%]+$/.test(u);
async function gambarSrc(r){
  if(!r.startsWith('fs:')){ if(!aman(r)) throw 0; return r; }
  const id=r.slice(3);
  if(!G[id]) G[id]=getDoc(doc(db,'gambar',id)).then(d=>d.data().data).catch(e=>{delete G[id];throw e;});
  return G[id];
}
$('gSoal').addEventListener('click',()=>$('gSoal').classList.toggle('besar'));
let mengirim=false, habisFlag=false;
let ujian, ref, jawab={}, ragu={}, i=0, habis, tik, namaPeserta='', urut=[], opsiUrut=[];

// logo imgur gagal dimuat -> pakai teks
$('logo').addEventListener('error',()=>{$('logo').hidden=true;$('logoteks').hidden=false;});
$('logoU').addEventListener('error',()=>{$('logoU').hidden=true;$('logoUteks').hidden=false;});
const MASKOT=''; // opsional: isi link gambar karakter (imgur) untuk layar Cek Akun
if(MASKOT){$('maskot').src=MASKOT;$('maskot').hidden=false;$('cek').classList.add('ada-maskot');}
$('thn').textContent=new Date().getFullYear();
$('logoC').src=$('logo').getAttribute('src');
$('logoC').addEventListener('error',()=>{$('logoC').hidden=true;$('logoCteks').hidden=false;});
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

// ---- kisi-kisi (daftar file .zip, boleh dibuka tanpa login) ----
let kisiData=[];
$('kisiBtn').addEventListener('click',async()=>{
  $('masuk').hidden=true;$('kisi').hidden=false;window.scrollTo(0,0);$('kisiList').textContent='Memuat...';
  try{
    const s=await getDocs(collection(db,'kisi'));
    kisiData=s.docs.map(d=>d.data()).sort((a,b)=>(b.dibuat?.toMillis?.()||0)-(a.dibuat?.toMillis?.()||0));
    tampilKisi();
  }catch(e){$('kisiList').textContent='Gagal memuat kisi-kisi.';}
});
function tampilKisi(){
  const q=$('kisiCari').value.trim().toLowerCase();
  const aman=u=>/^https?:\/\//i.test(u)||/^[\w\-./%]+$/.test(u);
  const l=kisiData.filter(k=>aman(k.url||'')&&[k.judul,k.mapel].join(' ').toLowerCase().includes(q));
  $('kisiList').innerHTML=l.map(k=>`<div class="kisi-item"><span class="kisi-ik"><svg><use href="#i-zip"/></svg></span><div class="kisi-tx"><b>${esc(k.judul||'')}</b><small>${esc(k.mapel||'Umum')}</small></div><a class="kisi-unduh" href="${esc(k.url)}" download target="_blank" rel="noopener">Unduh</a></div>`).join('')||'<p>Belum ada kisi-kisi.</p>';
}
$('kisiCari').addEventListener('input',tampilKisi);
$('kisiKembali').addEventListener('click',()=>{$('kisi').hidden=true;$('masuk').hidden=false;});

let ctx=null; // data peserta di layar Cek Akun
// ---- langkah 1: login lalu tampilkan Cek Akun (timer BELUM jalan) ----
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
    const p=await getDoc(ref);
    if(p.exists()&&p.data().selesai) return tamat('Kamu sudah menyelesaikan ujian ini. Jawaban sudah tersimpan.');
    ctx={user,kode,id,nama,kelas,lanjut:p.exists()};
    isiCek(); $('masuk').hidden=true; $('cek').hidden=false; window.scrollTo(0,0);
  }catch(e){
    console.error(e);
    $('pesan').textContent='Gagal masuk. Cek koneksi dan coba lagi.';
    $('mulai').disabled=false;
  }
});
function isiCek(){
  $('c-nama').textContent=ctx.nama; $('c-id').textContent=ctx.id;
  $('c-mapel').textContent=ujian.judul||ctx.kode; $('c-kelas').textContent=ctx.kelas;
  $('c-durasi').textContent=`${ujian.durasi} menit \u2022 ${ujian.soal.length} soal`;
  $('mulaiTeks').textContent=ctx.lanjut?'Lanjutkan Ujian':'Mulai Ujian';
  $('mulaiUjian').disabled=false; $('pesanCek').textContent='';
}
async function keluar(){
  try{ await signOut(auth); }catch(e){}
  ctx=null; $('pass').value=''; $('pesan').textContent=''; $('mulai').disabled=false;
  $('cek').hidden=true; $('masuk').hidden=false;
}
$('logout').addEventListener('click',keluar);
$('keluarUjian').addEventListener('click',keluar);
$('salin').addEventListener('click',async()=>{
  try{ await navigator.clipboard.writeText(ctx.id); toast('ID peserta berhasil disalin.','ok'); }
  catch(e){ toast('Gagal menyalin ID.','err'); }
});

// ---- langkah 2: Mulai Ujian -> baru catat waktu mulai & buka soal ----
$('mulaiUjian').addEventListener('click', async () => {
  $('mulaiUjian').disabled=true; $('pesanCek').textContent='Memuat ujian...';
  const {user,kode,id,nama,kelas}=ctx;
  try{
    const p=await getDoc(ref);
    if(!p.exists()) await setDoc(ref,{id,nama,kelas,jawab:{},mulai:serverTimestamp(),selesai:null});
    else if(p.data().selesai) return tamat();
    // ping = jam server, biar jam HP yang ngaco tidak berpengaruh
    try{ await updateDoc(ref,{ping:serverTimestamp()}); }catch(e){ if(e.code==='permission-denied'){ try{ await updateDoc(ref,{selesai:serverTimestamp(),otomatis:true}); }catch(_){} return tamat('Waktu ujian sudah habis. Jawaban kamu sudah dikumpulkan.','Waktu Habis'); } throw e; }
    const d=(await getDoc(ref)).data();
    jawab=d.jawab; ragu=d.ragu||{};
    habis=Date.now()+ujian.durasi*60000-(d.ping.toMillis()-d.mulai.toMillis());
    const N=ujian.soal.length, rnd=mulberry32(seedDari(user.uid+kode));
    if(ujian.acak===false){urut=[...Array(N).keys()];opsiUrut=ujian.soal.map(s=>[...s.o.keys()]);}
    else{urut=kocok(N,rnd);opsiUrut=ujian.soal.map(s=>kocok(s.o.length,rnd));}
    $('cek').hidden=true; $('ujian').hidden=false;
    isiHeader(); render(); waktu(); tik=setInterval(waktu,1000);
  }catch(e){
    console.error(e);
    $('pesanCek').textContent='Gagal memulai ujian. Cek koneksi dan coba lagi.';
    $('mulaiUjian').disabled=false;
  }
});

function isiHeader(){
  $('hai').textContent=`Halo, ${namaPeserta}`;
  $('mapel').textContent=$('mapelM').textContent=ujian.judul||'';
  $('logoU').src=$('logo').getAttribute('src');
}
function render(){
  const N=ujian.soal.length, q=urut[i], s=ujian.soal[q], t=Object.keys(jawab).length;
  $('no').textContent=i+1;
  $('soal').textContent=s.q;
  const gi=$('gSoal'), kg=q+'|'+(s.img||'');
  if(gi.dataset.k!==kg){
    gi.dataset.k=kg; gi.classList.remove('besar');
    if(s.img){ gi.hidden=false; gi.removeAttribute('src'); gambarSrc(s.img).then(u=>{ if(gi.dataset.k===kg) gi.src=u; }).catch(()=>{ gi.hidden=true; }); }
    else gi.hidden=true;
  }
  const nx=ujian.soal[urut[i+1]]; if(nx&&nx.img) gambarSrc(nx.img).catch(()=>{});
  $('opsi').innerHTML=opsiUrut[q].map((o,j)=>`<button class="opsi ${jawab[q]===o?'on':''}" data-n="${o}"><b>${'ABCDE'[j]}</b><span>${esc(s.o[o])}</span></button>`).join('');
  $('nomor').innerHTML=urut.map((x,n)=>`<button data-i="${n}" class="${n===i?'kini ':''}${x in ragu?'ragu':x in jawab?'isi':''}">${n+1}</button>`).join('');
  $('prog').textContent=`${t} / ${N} soal`;
  $('selesaiBtn').textContent=t<N?`Selesai Ujian (${N-t} belum dijawab)`:'Selesai Ujian';
  $('selesaiBtn').classList.toggle('redup',t<N);
  $('barisi').style.width=`${t/N*100}%`;
  $('badgeRagu').hidden=!(q in ragu);
  $('ragu').classList.toggle('aktif',q in ragu);
  $('prev').disabled=i===0;
  $('nextTeks').textContent=i===N-1?'Selesai Ujian':'Selanjutnya';
}
function pindah(n){i=n;render();window.scrollTo({top:0,behavior:'smooth'});}
function simpan(){
  if(mengirim) return;
  $('status').textContent='Menyimpan...';
  updateDoc(ref,{jawab:{...jawab},ragu:{...ragu}})
    .then(()=>$('status').textContent='Tersimpan')
    .catch(()=>{ $('status').textContent='Gagal menyimpan, cek koneksi.'; toast('Jawaban belum tersimpan. Periksa koneksi internet kamu.','err'); });
}
$('opsi').addEventListener('click',e=>{const b=e.target.closest('[data-n]'); if(!b||mengirim)return; jawab[urut[i]]=+b.dataset.n; render(); simpan();});
$('nomor').addEventListener('click',e=>{const b=e.target.closest('[data-i]'); if(b) pindah(+b.dataset.i);});
$('prev').addEventListener('click',()=>pindah(i-1));
$('next').addEventListener('click',()=>{ i===ujian.soal.length-1 ? tanya() : pindah(i+1); });
$('ragu').addEventListener('click',()=>{ if(mengirim)return; const q=urut[i]; if(q in ragu) delete ragu[q]; else ragu[q]=true; render(); simpan(); });
$('selesaiBtn').addEventListener('click',tanya);
async function tanya(){
  if(habisFlag) return kirim(true);
  // semua soal wajib terjawab sebelum dikumpulkan manual (saat waktu habis tetap dikumpulkan otomatis)
  const belum=urut.map((q,n)=>q in jawab?0:n+1).filter(Boolean);
  if(belum.length){
    const daftar=belum.length>12?belum.slice(0,12).join(', ')+', ...':belum.join(', ');
    const ke=await konfirmasi({
      judul:'Belum bisa mengakhiri ujian',
      pesan:`Masih ada ${belum.length} soal yang belum dijawab:\nNomor ${daftar}.\nSemua soal harus dijawab sebelum ujian dikumpulkan.`,
      ya:`Ke soal nomor ${belum[0]}`, batal:'Tutup', jenis:'bahaya'
    });
    if(ke) pindah(belum[0]-1);
    return;
  }
  const r=Object.keys(ragu).length;
  const ya=await konfirmasi({
    judul:'Anda yakin akan mengakhiri ujian?',
    pesan:(r?`${r} soal masih ditandai ragu-ragu.`:'Semua soal sudah dijawab.')+'\nJawaban tidak bisa diubah setelah dikumpulkan.',
    centang:'Centang jika ingin menyelesaikan ujian',
    ya:'Selesaikan Ujian', batal:'Kembali'
  });
  if(ya&&!mengirim) kirim(false);
}
// kumpulkan jawaban: manual (tombol) atau otomatis saat waktu habis, selesai atau belum
async function kirim(otomatis){
  if(mengirim) return; mengirim=true;
  if(otomatis) habisFlag=true;
  clearInterval(tik);
  tutupDialog();
  $('ujian').classList.add('kunci');
  $('status').textContent=otomatis?'Waktu habis. Jawaban dikumpulkan otomatis...':'Mengumpulkan jawaban...';
  for(let n=0;n<8;n++){
    try{
      try{ await updateDoc(ref,{jawab,ragu,selesai:serverTimestamp(),...(otomatis?{otomatis:true}:{})}); }
      catch(e){
        // telat sedikit (HP mati layar dll): rules hanya mengizinkan menutup ujian, jawaban sudah tersimpan tiap klik
        if(e.code!=='permission-denied'||Date.now()<habis-1000) throw e;
        await updateDoc(ref,{selesai:serverTimestamp(),otomatis:true});
      }
      return tamat(otomatis?'Waktu habis. Jawaban kamu sudah dikumpulkan otomatis.':undefined,otomatis?'Waktu Habis':undefined);
    }catch(e){
      console.error(e);
      $('status').textContent=`Gagal mengumpulkan (${e.code||e.message}). Mencoba lagi...`;
      await new Promise(r=>setTimeout(r,3000));
    }
  }
  mengirim=false;
  if(!habisFlag) $('ujian').classList.remove('kunci');
  $('status').textContent='Belum berhasil terkirim. Periksa koneksi, lalu tekan Selesai Ujian untuk mencoba lagi.';
}
function waktu(){
  const t=Math.max(0,Math.round((habis-Date.now())/1000)), p=x=>String(x).padStart(2,'0');
  $('timer').textContent=`${p(Math.floor(t/3600))}:${p(Math.floor(t%3600/60))}:${p(t%60)}`;
  $('timer').classList.toggle('kritis',t<300);
  if(!t&&!mengirim) kirim(true);
}
// saat tab/HP aktif lagi, cek waktu langsung (timer ditahan browser saat layar mati)
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&habis&&!mengirim) waktu(); });
function tamat(m,judul){clearInterval(tik); $('masuk').hidden=$('cek').hidden=$('kisi').hidden=$('ujian').hidden=true; if(m)$('selesaiPesan').textContent=m; if(judul)$('selesaiJudul').textContent=judul; $('selesai').hidden=false;}

// kembali ke halaman login setelah ujian dikumpulkan / waktu habis (muat ulang supaya semua status bersih)
$('kembaliLogin').addEventListener('click',async()=>{ try{ await signOut(auth); }catch(e){} location.reload(); });

// sertifikat: nama + tanggal ujian + tanda tangan (diatur admin)
$('unduhSert').addEventListener('click',async()=>{
  const b=$('unduhSert'); b.disabled=true; b.textContent='Menyiapkan sertifikat...';
  try{
    const [p,s]=await Promise.all([getDoc(ref),getDoc(doc(db,'sertifikat','umum')).catch(()=>null)]);
    const t=p.exists()&&p.data().mulai?p.data().mulai.toDate():new Date();
    const tgl=[String(t.getDate()).padStart(2,'0'),String(t.getMonth()+1).padStart(2,'0'),t.getFullYear()].join('/');
    const nama=namaPeserta||'Peserta';
    await unduhSertifikat({nama,tanggal:tgl,ttd:s&&s.exists()?(s.data().ttd||''):''},'Sertifikat-'+nama.replace(/[^\w]+/g,'-')+'.png');
    toast('Sertifikat berhasil diunduh.','ok');
  }catch(e){ console.error(e); toast('Gagal membuat sertifikat. '+(e&&e.message?e.message:'Coba lagi.'),'err'); }
  b.disabled=false; b.textContent='Unduh Sertifikat';
});
