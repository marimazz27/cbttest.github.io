// Membuat sertifikat PNG langsung di browser (canvas) dari templat sertifikat-bg.jpg
const muat=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('Gagal memuat gambar'));i.src=src;});

// nama file templat yang dicoba berurutan (jaga-jaga salah nama saat upload)
const KANDIDAT=['sertifikat-bg.jpg','sertifikat-bg.png','sertifikat-bg.jpeg','sertifikat.jpg','sertifikat.png'];
async function muatTemplat(){
  for(const n of KANDIDAT){ try{ return await muat(n); }catch(e){} }
  throw new Error('Templat sertifikat tidak ditemukan. Pastikan file sertifikat-bg.jpg ada di folder yang sama dengan index.html.');
}

export async function buatSertifikat({nama,tanggal,ttd}){
  try{ // pastikan font tulisan tangan siap (maks 2,5 detik), kalau gagal pakai font cadangan
    await Promise.race([Promise.all([document.fonts.load('700 100px "Dancing Script"'),document.fonts.load('800 30px "Plus Jakarta Sans"')]),new Promise(r=>setTimeout(r,2500))]);
  }catch(e){}
  const bg=await muatTemplat();
  const c=document.createElement('canvas');c.width=bg.width;c.height=bg.height;
  const x=c.getContext('2d');x.drawImage(bg,0,0);
  x.scale(bg.width/1536,bg.width/1536); // koordinat di bawah dihitung untuk lebar 1536, ukuran gambar lain otomatis menyesuaikan
  // nama peserta (otomatis mengecil kalau panjang)
  x.fillStyle='#14287a';x.textAlign='center';x.textBaseline='middle';
  let s=130;
  do{x.font=`700 ${s}px "Dancing Script","Brush Script MT",cursive`;s-=4;}while(x.measureText(nama).width>720&&s>40);
  x.fillText(nama,768,438);
  // tanggal ujian di kotak biru kiri bawah
  x.fillStyle='#fff';x.textAlign='left';x.textBaseline='alphabetic';
  s=30;do{x.font=`800 ${s}px "Plus Jakarta Sans",sans-serif`;s-=1;}while(x.measureText(tanggal).width>185&&s>14);
  x.fillText(tanggal,239,906);
  // tanda tangan di atas garis (multiply: latar putih gambar ikut hilang)
  if(ttd){
    const t=await muat(ttd),r=Math.min(300/t.width,100/t.height),w=t.width*r,h=t.height*r;
    x.globalCompositeOperation='multiply';x.drawImage(t,1250-w/2,898-h,w,h);x.globalCompositeOperation='source-over';
  }
  return c;
}

export async function unduhSertifikat(data,namaBerkas){
  const c=await buatSertifikat(data);
  const b=await new Promise(r=>c.toBlob(r,'image/png'));
  const u=URL.createObjectURL(b),a=document.createElement('a');
  a.href=u;a.download=namaBerkas;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),4000);
}
