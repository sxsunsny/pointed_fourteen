const $ = id => document.getElementById(id);
const icon = n => `<i class="fa-solid fa-${n}" aria-hidden="true"></i>`;
const norm = s => s.trim().toLowerCase().replace(/\s+/g, '');
// ข้อมูลที่ใช้ร่วมกันทุกหน้า เก็บในเบราว์เซอร์เครื่องนี้
// ลิงก์ชีตคำตอบที่ฝังไว้
const SHEET = 'https://docs.google.com/spreadsheets/d/1UdClU3nRoNilUfc-CBspIqMNbZ8MDHp8yb9nr-ClDhc/edit?resourcekey=&gid=1241777706#gid=1241777706';
const store = {
  get(k){ try { return localStorage.getItem('buddy.' + k) || (k === 'url' ? SHEET : ''); } catch { return k === 'url' ? SHEET : ''; } },
  set(k, v){ try { localStorage.setItem('buddy.' + k, v); } catch {} }
};
// อ่าน CSV หรือข้อความที่คัดลอกจาก Sheets (คั่นด้วยแท็บ)
function parse(text){
  const sep = text.split('\n')[0].includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++){
    const c = text[i];
    if (q){ if (c === '"'){ if (text[i+1] === '"'){ cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep){ row.push(cell); cell = ''; }
    else if (c === '\n'){ row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  row.push(cell); rows.push(row);
  return rows;
}

// สับไพ่แบบ Fisher-Yates
function shuffle(a){
  for (let i = a.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// หาคอลัมน์จากหัวตาราง ถ้าไม่เจอใช้ลำดับ: ชื่อ, เดา
function columns(head){
  const off = /timestamp|ประทับเวลา/i.test(head[0] || '') ? 1 : 0;
  const find = re => head.findIndex((h, i) => i >= off && re.test(h));
  const no = find(/เลขที่/);
  const guess = find(/คิดว่า|เดา|บัดเดอร์|บัดดี้/);
  const name = find(/เจ้าคือ|ชื่อ/);
  const free = head.map((h, i) => i).filter(i => i >= off && i !== no);
  return {no, name: name >= 0 ? name : free[0] ?? off, guess: guess >= 0 ? guess : free[1] ?? off + 1, why: find(/เหตุผล|คำใบ้/)};
}

// รายการคำตอบ ชื่อซ้ำใช้คำตอบล่าสุด
function load(){
  const rows = parse(store.get('data').trim());
  const col = columns(rows.shift() || []);
  const map = new Map();
  rows.forEach(r => {
    const name = (r[col.name] || '').trim(), guess = (r[col.guess] || '').trim();
    if (name && guess) map.set(norm(name), {name, guess, no:(r[col.no] || '').trim(), why:(r[col.why] || '').trim()});
  });
  return [...map.values()];
}
// แปลงลิงก์ Google Sheet ให้เป็นลิงก์ CSV
function csvUrl(link){
  const u = new URL(link.trim());
  if (u.hostname !== 'docs.google.com' || !u.pathname.startsWith('/spreadsheets/')) throw new Error('bad link');
  const gid = (u.search + u.hash).match(/gid=(\d+)/);
  const g = gid ? '&gid=' + gid[1] : '';
  const pub = u.pathname.match(/\/d\/e\/([\w-]+)/);
  if (pub) return `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?output=csv${g}`;
  const id = u.pathname.match(/\/d\/([\w-]+)/);
  if (!id) throw new Error('bad link');
  return `https://docs.google.com/spreadsheets/d/${id[1]}/gviz/tq?tqx=out:csv&headers=1${g}`;
}

async function fetchSheet(){
  const res = await fetch(csvUrl(store.get('url')), {cache:'no-store'});
  const text = await res.text();
  if (!res.ok || text.trim().startsWith('<')) throw new Error('no access');
  store.set('data', text);
}
// Live: ดึงชีตทันที แล้วทุก 10 วินาที
function live(onUpdate){
  let busy = false;
  const badge = (ok, text) => {
    $('live').hidden = false;
    $('live').classList.toggle('off', !ok);
    $('live').querySelector('span').textContent = text;
  };
  async function tick(){
    if (busy || !store.get('url')) return;
    busy = true;
    try {
      await fetchSheet(); onUpdate();
      badge(true, 'LIVE อัปเดตล่าสุด ' + new Date().toLocaleTimeString('th-TH'));
    } catch { badge(false, 'เชื่อมต่อชีตไม่ได้ กำลังลองใหม่'); }
    busy = false;
  }
  setInterval(tick, 10000); tick();
}
