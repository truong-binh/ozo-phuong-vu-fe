import React, { useEffect, useMemo, useState } from 'react';

const DEFAULT_URL =
  'https://bgptnxhanmd.sg.larksuite.com/wiki/O6r6wP2Jki7nb0kQHz8lXm0Qgkb?fromScene=spaceOverview&sheet=60207f';

const BACKEND_URL = ''; // Để trống khi chạy dev ở localhost để dùng Vite Proxy (tránh lỗi cookie)

function numToCol(n) {
  let s = '';
  n += 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
function letterToNum(s) {
  let n = 0;
  for (const ch of String(s).toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

const CFG_KEY = 'lark-excel-tool-cfg';
const defaultCfg = {
  // Lark source
  sheetId: '',
  larkSheetName: '',
  lastCol: 'BZ',
  maxRows: 5000,
  headerRow: 2,
  skuCol: 'B',
  orderCol: 'J',
  recvCol: 'K',
  statusCol: 'AQ',
  processValue: 'On process',
  // Excel target
  targetSheet: 'Tồn kho & Kế hoạch đặt hàng',
  excelKeyCol: 'A',
  excelTargetCol: 'H',
  excelFirstRow: 3,
};

const box = { border: '1px solid #dcdfe4', borderRadius: 10, padding: 16, marginBottom: 16, background: '#fff' };
const label = { display: 'block', fontSize: 13, color: '#555', marginBottom: 4 };
const input = { padding: '7px 9px', border: '1px solid #cbd2da', borderRadius: 7, fontSize: 14 };
const btn = { padding: '9px 16px', border: 'none', borderRadius: 8, background: '#2b6cb0', color: '#fff', fontSize: 14, cursor: 'pointer' };

export default function App() {
  const [mode, setMode] = useState(() => localStorage.getItem('mode') || 'upload'); // 'upload' | 'live'
  const [status, setStatus] = useState(null);
  const [url, setUrl] = useState(DEFAULT_URL);
  const [sheets, setSheets] = useState([]); // live: [{sheetId,title}] ; upload: [name]
  const [previewBySheet, setPreviewBySheet] = useState({}); // upload: name -> rows
  const [livePreview, setLivePreview] = useState(null);
  const [larkFile, setLarkFile] = useState(null);
  const [templateFile, setTemplateFile] = useState(null);
  const [cfg, setCfg] = useState(() => {
    try {
      return { ...defaultCfg, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') };
    } catch {
      return defaultCfg;
    }
  });
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);

  useEffect(() => {
  fetch(`${BACKEND_URL}/api/status`, { credentials: 'include' })
    .then((r) => r.json()).then(setStatus).catch(() => {});
}, []);
  useEffect(() => localStorage.setItem(CFG_KEY, JSON.stringify(cfg)), [cfg]);
  useEffect(() => localStorage.setItem('mode', mode), [mode]);

  const set = (k) => (e) => setCfg((c) => ({ ...c, [k]: e.target.value }));

  const preview = mode === 'upload' ? previewBySheet[cfg.larkSheetName] : livePreview;

  const colOptions = useMemo(() => {
    const n = Math.max(60, cfg.lastCol ? letterToNum(cfg.lastCol) : 60);
    return Array.from({ length: n }, (_, i) => numToCol(i));
  }, [cfg.lastCol]);

  async function onLarkFile(f) {
    setLarkFile(f);
    setError('');
    if (!f) return;
    setBusy('local-sheets');
    try {
      const fd = new FormData();
      fd.append('larkfile', f);
      const r = await fetch(`${BACKEND_URL}/api/local-sheets`, {
  method: 'POST', body: fd, credentials: 'include',
});
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Lỗi đọc file');
      setSheets(d.sheets);
      setPreviewBySheet(d.preview);
      if (!cfg.larkSheetName || !d.sheets.includes(cfg.larkSheetName)) {
        setCfg((c) => ({ ...c, larkSheetName: d.sheets[0] }));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function resolve() {
    setError('');
    setBusy('resolve');
    try {
    const r = await fetch(`${BACKEND_URL}/api/resolve`, {
  method: 'POST', credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url }),
});
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Lỗi');
      setSheets(d.sheets);
      if (d.sheets[0]) setCfg((c) => ({ ...c, sheetId: c.sheetId || d.sheets[0].sheetId }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function livePreviewLoad() {
    setError('');
    setBusy('preview');
    try {
      const r = await fetch(`${BACKEND_URL}/api/preview`, {
  method: 'POST', credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ sheetId: cfg.sheetId, lastCol: cfg.lastCol, rows: 20 }),
});
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Lỗi');
      setLivePreview(d.values);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function generate() {
    setError('');
    setSummary(null);
    if (!templateFile) return setError('Chưa chọn file Excel mẫu (.xlsx)');
    if (!cfg.skuCol) return setError('Chưa chọn cột Mã SKU');
    setBusy('generate');
    try {
      let r;
      if (mode === 'upload') {
        if (!larkFile) return setError('Chưa chọn file export từ Lark');
        const fd = new FormData();
        fd.append('template', templateFile);
        fd.append('larkfile', larkFile);
        fd.append('config', JSON.stringify(cfg));
        r = await fetch(`${BACKEND_URL}/api/generate-local`, { method: 'POST', body: fd, credentials: 'include' });
      } else {
        if (!cfg.sheetId) return setError('Chưa chọn sheet Lark');
        const fd = new FormData();
        fd.append('file', templateFile);
        fd.append('config', JSON.stringify(cfg));
        r  = await fetch(`${BACKEND_URL}/api/generate`, { method: 'POST', body: fd, credentials: 'include' });
      }
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || 'Lỗi tạo file');
      }
      const sumHeader = r.headers.get('X-Summary');
      if (sumHeader) setSummary(JSON.parse(decodeURIComponent(sumHeader)));
      const blob = await r.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (templateFile.name || 'ket-qua').replace(/\.xlsx$/i, '') + ' - da cap nhat.xlsx';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  const colSelect = (k, hint) => (
    <div>
      <label style={label}>{hint}</label>
      <select style={{ ...input, minWidth: 90 }} value={cfg[k]} onChange={set(k)}>
        <option value="">— chọn —</option>
        {colOptions.map((c) => {
          const head = preview && preview[cfg.headerRow - 1] && preview[cfg.headerRow - 1][letterToNum(c) - 1];
          return (
            <option key={c} value={c}>
              {c}
              {head ? ` · ${String(head).slice(0, 18)}` : ''}
            </option>
          );
        })}
      </select>
    </div>
  );

  const tab = (id, text) => (
    <button
      onClick={() => setMode(id)}
      style={{
        ...btn,
        background: mode === id ? '#2b6cb0' : '#edf2f7',
        color: mode === id ? '#fff' : '#2d3748',
      }}
    >
      {text}
    </button>
  );

  return (
    <div style={{ maxWidth: 920, margin: '0 auto', padding: 24, fontFamily: 'Segoe UI, system-ui, sans-serif', color: '#222' }}>
      <h1 style={{ fontSize: 22 }}>Cập nhật cột "Hàng đang về" từ Lark → Excel</h1>
      <p style={{ color: '#666', fontSize: 14, marginTop: -6 }}>
        Tính <b>SL đặt − SL nhận</b> cho các lô <b>On process</b>, cộng dồn theo mã, ghi vào cột G của file mẫu
        (giữ nguyên Power Query/Pivot).
      </p>

      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {tab('upload', '① Upload file export (không cần đăng nhập)')}
        {tab('live', '② Tự động từ link Lark (cần app)')}
      </div>

      {error && <div style={{ ...box, borderColor: '#e53e3e', background: '#fff5f5', color: '#c53030' }}>{error}</div>}

      {mode === 'upload' ? (
        <div style={box}>
          <b>1. Chọn file export từ Lark</b>
          <div style={{ fontSize: 13, color: '#666', margin: '4px 0 10px' }}>
            Mở link Lark Sheet → góc trên phải <b>… → Export → Excel/CSV</b> → chọn file đó ở đây.
          </div>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => onLarkFile(e.target.files[0])} />
          {busy === 'local-sheets' && <span style={{ marginLeft: 8, color: '#888' }}>Đang đọc…</span>}
          {sheets.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <label style={label}>Sheet trong file export</label>
              <select style={input} value={cfg.larkSheetName} onChange={set('larkSheetName')}>
                {sheets.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      ) : (
        <>
          <div style={box}>
            <b>1. Đăng nhập Lark</b>
            {!status ? (
              <div style={{ color: '#888' }}>Đang kiểm tra…</div>
            ) : !status.hasCreds ? (
              <div style={{ color: '#c53030', marginTop: 8 }}>
                Server chưa cấu hình <code>LARK_APP_ID/LARK_APP_SECRET</code>. Xem <code>README-SETUP.md</code>, hoặc dùng chế độ ①.
              </div>
            ) : status.loggedIn ? (
              <div style={{ marginTop: 8, color: '#2f855a' }}>
                ✔ Đã đăng nhập.{' '}
                <button style={{ ...btn, background: '#718096', padding: '4px 10px' }}
                  onClick={() => fetch(`${BACKEND_URL}/api/logout`, { method: 'POST', credentials: 'include' }).then(() => location.reload())}>
                  Đăng xuất
                </button>
              </div>
            ) : (
              <div style={{ marginTop: 8 }}>
                <a href={`${BACKEND_URL}/auth/login`}><button style={btn}>Đăng nhập bằng Lark</button></a>
              </div>
            )}
          </div>
          <div style={box}>
            <b>2. Kết nối Lark Sheet</b>
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input style={{ ...input, flex: 1 }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Dán link Lark…" />
              <button style={btn} disabled={busy === 'resolve'} onClick={resolve}>
                {busy === 'resolve' ? 'Đang kết nối…' : 'Kết nối'}
              </button>
            </div>
            {sheets.length > 0 && sheets[0].sheetId && (
              <div style={{ marginTop: 12, display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' }}>
                <div>
                  <label style={label}>Chọn sheet</label>
                  <select style={input} value={cfg.sheetId} onChange={set('sheetId')}>
                    {sheets.map((s) => <option key={s.sheetId} value={s.sheetId}>{s.title}</option>)}
                  </select>
                </div>
                <button style={{ ...btn, background: '#4a5568' }} disabled={busy === 'preview'} onClick={livePreviewLoad}>
                  {busy === 'preview' ? 'Đang tải…' : 'Xem trước cột'}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* mapping */}
      <div style={box}>
        <b>{mode === 'upload' ? '2' : '3'}. Chọn cột &amp; công thức</b>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 10 }}>
          <div>
            <label style={label}>Dòng tiêu đề</label>
            <input style={{ ...input, width: 70 }} type="number" value={cfg.headerRow} onChange={set('headerRow')} />
          </div>
          {colSelect('skuCol', 'Cột Mã SKU')}
          {colSelect('orderCol', 'Cột SL đặt')}
          {colSelect('recvCol', 'Cột SL nhận')}
          {colSelect('statusCol', 'Cột Tình trạng')}
          <div>
            <label style={label}>Giá trị "đang về"</label>
            <input style={{ ...input, width: 130 }} value={cfg.processValue} onChange={set('processValue')} />
          </div>
        </div>
        <div style={{ fontSize: 13, color: '#666', marginTop: 10 }}>
          G[mã] = Σ(SL đặt − SL nhận) cho dòng Tình trạng = "{cfg.processValue}", cộng dồn theo mã. Khớp theo cột{' '}
          {cfg.excelKeyCol} → ghi vào {cfg.excelTargetCol} của sheet "{cfg.targetSheet}" (từ dòng {cfg.excelFirstRow}).
        </div>
      </div>

      {/* file + run */}
      <div style={box}>
        <b>{mode === 'upload' ? '3' : '4'}. Chọn file Excel mẫu &amp; tạo kết quả</b>
        <div style={{ marginTop: 10 }}>
          <input type="file" accept=".xlsx" onChange={(e) => setTemplateFile(e.target.files[0])} />
        </div>
        <button style={{ ...btn, marginTop: 12, background: '#2f855a' }} disabled={busy === 'generate'} onClick={generate}>
          {busy === 'generate' ? 'Đang xử lý…' : 'Tạo file Excel đã cập nhật'}
        </button>
        {summary && (
          <div style={{ marginTop: 12, fontSize: 14, background: '#f0fff4', padding: 12, borderRadius: 8 }}>
            ✔ Đã ghi <b>{summary.written}</b> mã. Lô "đang về": {summary.processRows}. Mã khác nhau: {summary.distinctSku}.
            {summary.missingCount > 0 && (
              <div style={{ color: '#b7791f', marginTop: 6 }}>
                ⚠ {summary.missingCount} mã có bên Lark nhưng KHÔNG thấy trong Excel: {summary.missing.join(', ')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
