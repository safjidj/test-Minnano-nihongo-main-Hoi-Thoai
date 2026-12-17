// API bảng xếp hạng. Cần gắn D1 vào dự án với tên biến: DB. Bảng tự tạo ở lần gọi đầu tiên.
const A = ['Hoa Đào', 'Mây Trắng', 'Gió Xuân', 'Cáo Nhỏ', 'Mèo Con', 'Thỏ Ngọc', 'Sóc Nâu', 'Cú Mèo', 'Ếch Xanh', 'Hươu Sao', 'Cá Chép', 'Chim Én', 'Trăng Non', 'Sao Mai', 'Lá Phong', 'Hạc Trắng', 'Gấu Trúc', 'Núi Phú Sĩ'];
let ready = null;
const init = db => ready || (ready = db.batch([
  db.prepare('CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, secret_hash TEXT NOT NULL, code_hash TEXT NOT NULL, created_at INTEGER NOT NULL)'),
  db.prepare('CREATE TABLE IF NOT EXISTS xp_log (id INTEGER PRIMARY KEY AUTOINCREMENT, player_id TEXT NOT NULL, xp INTEGER NOT NULL, lesson INTEGER, mode INTEGER, pct INTEGER, ts INTEGER NOT NULL)'),
  db.prepare('CREATE INDEX IF NOT EXISTS i_xp_ts ON xp_log(ts)'),
  db.prepare('CREATE INDEX IF NOT EXISTS i_xp_p ON xp_log(player_id)')]));
const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
// Đầu tuần = thứ Hai 00:00 giờ Nhật (JST)
const weekStart = () => { const J = 9 * 36e5, t = Date.now() + J, dow = (new Date(t).getUTCDay() + 6) % 7; return Math.floor(t / 864e5) * 864e5 - dow * 864e5 - J; };

export async function onRequest({request, env}) {
  const out = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
  const db = env.DB;
  if (!db) return out({error: 'Chưa gắn D1 với tên biến DB'}, 500);
  try { await init(db); } catch (e) { ready = null; return out({error: 'db'}, 500); }
  const path = new URL(request.url).pathname.replace(/^\/api\//, '').replace(/\/$/, '');
  const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {};

  if (path === 'names') {
    const c = new Set();
    while (c.size < 8) c.add(A[Math.random() * A.length | 0] + ' ' + String(1 + Math.random() * 99 | 0).padStart(2, '0'));
    const l = [...c], r = await db.prepare(`SELECT name FROM players WHERE name IN (${l.map(() => '?').join()})`).bind(...l).all();
    const taken = new Set(r.results.map(x => x.name));
    return out({names: l.filter(n => !taken.has(n))});
  }
  if (path === 'join') {
    const m = /^(.+) (\d{2})$/.exec(String(body.name || ''));
    if (!m || !A.includes(m[1]) || !body.secret) return out({error: 'tên không hợp lệ'}, 400);
    const id = crypto.randomUUID(), al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => al[b % 32]).join('');
    try { await db.prepare('INSERT INTO players VALUES (?,?,?,?,?)').bind(id, body.name, await sha(String(body.secret)), await sha(code), Date.now()).run(); }
    catch (e) { return out({error: 'tên đã có người dùng'}, 409); }
    return out({id, code});
  }
  if (path === 'recover') {
    const p = await db.prepare('SELECT id, code_hash FROM players WHERE name = ?').bind(String(body.name || '')).first();
    if (!p || !body.secret || p.code_hash !== await sha(String(body.code || ''))) return out({error: 'sai'}, 403);
    await db.prepare('UPDATE players SET secret_hash = ? WHERE id = ?').bind(await sha(String(body.secret)), p.id).run();
    return out({id: p.id});
  }
  if (path === 'score') {
    const p = await db.prepare('SELECT secret_hash FROM players WHERE id = ?').bind(String(body.id || '')).first();
    if (!p || p.secret_hash !== await sha(String(body.secret || ''))) return out({error: 'sai'}, 403);
    // Không giới hạn XP; chỉ chặn giá trị rác
    const xp = Math.max(0, Math.min(1e6, body.xp | 0));
    await db.prepare('INSERT INTO xp_log (player_id, xp, lesson, mode, pct, ts) VALUES (?,?,?,?,?,?)').bind(body.id, xp, body.lesson | 0, body.mode | 0, body.pct | 0, Date.now()).run();
    return out({ok: 1});
  }
  if (path === 'history') {
    // Lịch sử học của một người chơi (công khai như bảng xếp hạng): 300 lần gần nhất
    const hid = new URL(request.url).searchParams.get('id') || '';
    const pl = await db.prepare('SELECT name FROM players WHERE id = ?').bind(hid).first();
    if (!pl) return out({error: 'not found'}, 404);
    const hr = await db.prepare('SELECT lesson, mode, pct, xp, ts FROM xp_log WHERE player_id = ? ORDER BY ts DESC LIMIT 300').bind(hid).all();
    return out({name: pl.name, rows: hr.results});
  }
  if (path === 'board') {
    const r = await db.prepare('SELECT p.id, p.name, SUM(CASE WHEN x.ts >= ? THEN x.xp ELSE 0 END) AS w, SUM(x.xp) AS t FROM players p JOIN xp_log x ON x.player_id = p.id GROUP BY p.id HAVING w > 0 ORDER BY w DESC, t DESC LIMIT 50').bind(weekStart()).all();
    return out({rows: r.results});
  }
  return out({error: 'not found'}, 404);
}
