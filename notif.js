// Notifikasi kustom: toast, dialog konfirmasi, dan dialog isian (pengganti alert/confirm/prompt bawaan browser)
const P={ok:'M5 13l4 4L19 7',err:'M6 6l12 12M18 6L6 18',info:'M12 7.5v.01M12 11v6',tanya:'M9.5 9a2.6 2.6 0 115 0c0 1.8-2.5 2-2.5 4M12 17v.01',bahaya:'M12 4l9 16H3zM12 10v4M12 17v.01'};
const svg=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};

/* ---------- toast ---------- */
let wadah=null;
export function toast(pesan,jenis){
  pesan=String(pesan);
  jenis=jenis||(/gagal|tidak valid|salah|belum|sudah dipakai|harus|dulu|^isi /i.test(pesan)?'err':/\.\.\.$|^memuat|^mengunggah|^menyimpan/i.test(pesan)?'info':'ok');
  if(!wadah){wadah=el('div');wadah.id='notifToast';document.body.appendChild(wadah);}
  while(wadah.children.length>=3)wadah.children[0].remove();
  const t=el('div','nt '+jenis),ik=el('span','nt-ik');
  ik.innerHTML=svg(P[jenis]);
  t.append(ik,el('span','nt-tx',pesan));
  wadah.appendChild(t);
  setTimeout(()=>t.classList.add('pergi'),3600);
  setTimeout(()=>t.remove(),4000);
}

/* ---------- dialog dasar ---------- */
const terbuka=new Set();
export function tutupDialog(){[...terbuka].forEach(f=>f());}
function dialog(isi,nilaiBatal){
  return new Promise(res=>{
    const w=el('div','nd'),kotak=el('div','nd-kotak');
    kotak.setAttribute('role','dialog');kotak.setAttribute('aria-modal','true');
    w.appendChild(kotak);
    let beres=false;
    const batalkan=()=>tutup(nilaiBatal);
    const tombol=e=>{if(e.key==='Escape')batalkan();};
    function tutup(v){
      if(beres)return;beres=true;
      terbuka.delete(batalkan);document.removeEventListener('keydown',tombol);
      w.classList.add('pergi');setTimeout(()=>w.remove(),200);res(v);
    }
    terbuka.add(batalkan);document.addEventListener('keydown',tombol);
    w.addEventListener('click',e=>{if(e.target===w)batalkan();});
    isi(kotak,tutup);
    document.body.appendChild(w);
  });
}

/* ---------- konfirmasi: resolve true / false ---------- */
export function konfirmasi({judul='Yakin?',pesan='',ya='Ya',batal='Batal',jenis='tanya',centang=''}={}){
  return dialog((k,tutup)=>{
    const ik=el('span','nd-ik '+jenis);ik.innerHTML=svg(P[jenis==='bahaya'?'bahaya':'tanya']);
    const bt=el('button','nd-batal',batal),by=el('button','nd-ya '+jenis,ya);
    bt.type='button';by.type='button';
    k.append(ik,el('h3','',judul),el('p','',pesan));
    if(centang){
      const l=el('label','nd-cek'),c=el('input');c.type='checkbox';by.disabled=true;
      c.addEventListener('change',()=>{by.disabled=!c.checked;});
      l.append(c,el('span','',centang));k.appendChild(l);
    }
    const a=el('div','nd-aksi');a.append(bt,by);k.appendChild(a);
    bt.addEventListener('click',()=>tutup(false));
    by.addEventListener('click',()=>{if(by.disabled)return;tutup(true);});
    if(!centang)setTimeout(()=>by.focus(),50);
  },false);
}

/* ---------- isian: resolve objek nilai / null ---------- */
export function formDialog({judul='Edit',field=[],ya='Simpan',batal='Batal'}={}){
  return dialog((k,tutup)=>{
    const ik=el('span','nd-ik tanya');ik.innerHTML=svg(P.tanya);
    k.append(ik,el('h3','',judul));
    const f=el('form','nd-form'),inp={};
    field.forEach(x=>{
      const l=el('label','',x.label),i=el('input');
      i.type=x.tipe||'text';i.value=x.nilai===undefined?'':x.nilai;
      inp[x.nama]=i;l.appendChild(i);f.appendChild(l);
    });
    const bt=el('button','nd-batal',batal),by=el('button','nd-ya tanya',ya);
    bt.type='button';by.type='submit';
    const a=el('div','nd-aksi');a.append(bt,by);f.appendChild(a);k.appendChild(f);
    bt.addEventListener('click',()=>tutup(null));
    f.addEventListener('submit',e=>{e.preventDefault();const o={};for(const n in inp)o[n]=inp[n].value;tutup(o);});
    setTimeout(()=>{const p=Object.values(inp)[0];if(p&&p.focus)p.focus();},50);
  },null);
}
