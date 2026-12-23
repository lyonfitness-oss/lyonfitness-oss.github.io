const LS = 'acompanhamento-nova-unidade-v2';
const STATUS_OPTIONS = [['pendente','Não iniciado'],['andamento','Em andamento'],['concluido','Concluído'],['na','Não se aplica']];
const DEFAULT_CONFIG = {
  alinhamento: ['Reunião de boas-vindas com o gestor direto','Apresentação das metas da unidade','Alinhamento de rotina e indicadores semanais','Cronograma de inauguração e responsabilidades','Padrões de operação e regras Smart Fit','Alinhamento de comunicação com o time','Prioridades dos primeiros 30/60/90 dias','Canal e frequência de reporte ao gestor'],
  infra: ['Obra / reforma concluída','Energia elétrica','Climatização / ar-condicionado','Iluminação','Internet e Wi-Fi','Catracas / controle de acesso','Equipamentos de musculação','Equipamentos de cardio','Peso livre','Área de aulas coletivas','Vestiários e chuveiros','Mobiliário e recepção','Sinalização e comunicação visual','Sistema operacional / TOTVS','Câmeras e segurança','Limpeza e manutenção','Alvará e licenças','Acessibilidade','Estoque de materiais'],
  indicadores: ['Matrículas novas','Cancelamentos','Receita total','Ticket médio','NPS','Frequência média']
};

function apiUrl(){ return (window.APP_CONFIG && window.APP_CONFIG.API_URL) || localStorage.getItem('anu_api') || ''; }
function uid(){ return Math.random().toString(36).slice(2,10); }
function esc(s){ return String(s==null?'':s).replace(/"/g,'&quot;').replace(/</g,'&lt;'); }

let state = { config: null, units: {} };
let code = null;
let unit = null;
let saveTimer = null, dirty = false;

function loadLocal(){
  try { const raw = localStorage.getItem(LS); if(raw) return JSON.parse(raw); } catch(e){}
  return null;
}
function persistLocal(){
  try { localStorage.setItem(LS, JSON.stringify({ config: state.config, units: state.units })); } catch(e){}
}

function defaultConfig(){
  return { alinhamento: DEFAULT_CONFIG.alinhamento.slice(), infra: DEFAULT_CONFIG.infra.slice(), indicadores: DEFAULT_CONFIG.indicadores.slice() };
}

function newUnitData(cfg){
  return {
    code:'', leader:'', manager:'', date:'', summary:'', updatedAt:'',
    expectativas:'',
    alinhamento: (cfg.alinhamento||[]).map(l => ({ id: uid(), label:l, status:'pendente', obs:'' })),
    infra: (cfg.infra||[]).map(l => ({ id: uid(), label:l, status:'pendente', obs:'' })),
    indicadores: (cfg.indicadores||[]).map(n => ({ id: uid(), nome:n, meta:'', realizado:'' })),
    conversas: [], plano: [],
    forcas:'', fraquezas:'', oportunidades:'', ameacas:''
  };
}

async function apiAll(){
  const url = apiUrl();
  if(!url) return null;
  const r = await fetch(url + '?action=all', { cache:'no-store' });
  const j = await r.json();
  if(!j || !j.ok) throw new Error('resposta inválida');
  return j;
}
async function apiPost(payload){
  const url = apiUrl();
  if(!url) return false;
  const r = await fetch(url, { method:'POST', body: JSON.stringify(payload), redirect:'follow' });
  const j = await r.json();
  return !!(j && j.ok);
}

async function boot(){
  const local = loadLocal();
  state.config = (local && local.config) || defaultConfig();
  state.units = (local && local.units) || {};

  if(apiUrl()){
    try {
      const j = await apiAll();
      if(j.config && (j.config.alinhamento || j.config.infra || j.config.indicadores)) state.config = j.config;
      if(j.units) state.units = j.units;
      persistLocal();
      setSave('ok','Sincronizado');
    } catch(e){ setSave('warn','Sem conexão — modo local'); }
  } else {
    setSave('warn','Modo local');
    document.getElementById('offlineBanner').style.display = 'block';
  }

  const codes = Object.keys(state.units).sort();
  if(codes.length === 0){
    const c = 'nova-unidade';
    state.units[c] = newUnitData(state.config);
    state.units[c].code = '';
    persistLocal();
    code = c;
  } else {
    code = codes[0];
  }
  unit = state.units[code];
  renderAll();
  renderUnitSelect();
}

function renderUnitSelect(){
  const sel = document.getElementById('unitSelect');
  const entries = Object.entries(state.units).map(([k,v]) => [k, v.code || '(sem código) ' + (v.leader||'')]);
  sel.innerHTML = entries.map(([k,label]) => `<option value="${esc(k)}"${k===code?' selected':''}>${esc(label)}</option>`).join('');
}
document.getElementById('unitSelect').addEventListener('change', e => {
  code = e.target.value; unit = state.units[code];
  renderAll();
});

function renderAll(){
  document.getElementById('unitCode').value = unit.code || '';
  document.getElementById('unitLeader').value = unit.leader || '';
  document.getElementById('unitManager').value = unit.manager || '';
  document.getElementById('unitDate').value = unit.date || '';
  document.getElementById('execSummary').value = unit.summary || '';
  document.getElementById('expectativas').value = unit.expectativas || '';
  document.getElementById('forcas').value = unit.forcas || '';
  document.getElementById('fraquezas').value = unit.fraquezas || '';
  document.getElementById('oportunidades').value = unit.oportunidades || '';
  document.getElementById('ameacas').value = unit.ameacas || '';
  renderAlinhamento(); renderConversas(); renderEstrategia(); renderInfra();
  renderUnitSelect();
}

function statusSelect(value, handler){
  return '<select class="status-sel status-' + value + '" onchange="' + handler + '">' +
    STATUS_OPTIONS.map(([v,l]) => '<option value="' + v + '"' + (v===value?' selected':'') + '>' + l + '</option>').join('') + '</select>';
}

function renderAlinhamento(){
  document.getElementById('tbody-alinhamento').innerHTML = (unit.alinhamento||[]).map(it => `
    <tr>
      <td><input value="${esc(it.label)}" oninput="setItem('alinhamento','${it.id}','label',this.value)"></td>
      <td>${statusSelect(it.status, `setItem('alinhamento','${it.id}','status',this.value,true)`)}</td>
      <td><input value="${esc(it.obs)}" placeholder="Observação" oninput="setItem('alinhamento','${it.id}','obs',this.value)"></td>
      <td><button class="icon-btn" onclick="delItem('alinhamento','${it.id}')" title="Remover">✕</button></td>
    </tr>`).join('');
  updateProgress();
}
function renderInfra(){
  document.getElementById('tbody-infra').innerHTML = (unit.infra||[]).map(it => `
    <tr>
      <td><input value="${esc(it.label)}" oninput="setItem('infra','${it.id}','label',this.value)"></td>
      <td>${statusSelect(it.status, `setItem('infra','${it.id}','status',this.value,true)`)}</td>
      <td><input value="${esc(it.obs)}" placeholder="Observação" oninput="setItem('infra','${it.id}','obs',this.value)"></td>
      <td><button class="icon-btn" onclick="delItem('infra','${it.id}')" title="Remover">✕</button></td>
    </tr>`).join('');
  updateProgress();
}
function renderConversas(){
  document.getElementById('tbody-conversas').innerHTML = (unit.conversas||[]).map(p => `
    <tr>
      <td><input value="${esc(p.nome)}" placeholder="Nome" oninput="setConv('${p.id}','nome',this.value)"></td>
      <td><input value="${esc(p.cargo)}" placeholder="Cargo" oninput="setConv('${p.id}','cargo',this.value)"></td>
      <td><input type="date" value="${esc(p.data)}" onchange="setConv('${p.id}','data',this.value)"></td>
      <td>${statusSelect(p.status, `setConv('${p.id}','status',this.value,true)`)}</td>
      <td><textarea placeholder="Pontos discutidos, feedback e plano" oninput="setConv('${p.id}','notas',this.value)">${esc(p.notas)}</textarea></td>
      <td><button class="icon-btn" onclick="delConv('${p.id}')" title="Remover">✕</button></td>
    </tr>`).join('');
  updateProgress();
}
function num(v){ const n = parseFloat(String(v==null?'':v).replace(',','.').replace(/[^\d.-]/g,'')); return isNaN(n)?null:n; }
function renderEstrategia(){
  document.getElementById('tbody-indicadores').innerHTML = (unit.indicadores||[]).map(k => {
    const meta = num(k.meta), real = num(k.realizado);
    let pct = '—';
    if(meta !== null && real !== null && meta !== 0){
      const p = Math.round((real/meta)*100);
      pct = '<span class="pill ' + (p>=100?'ok':p>=70?'warn':'bad') + '">' + p + '%</span>';
    }
    return `
    <tr>
      <td><input value="${esc(k.nome)}" oninput="setInd('${k.id}','nome',this.value)"></td>
      <td><input value="${esc(k.meta)}" oninput="setInd('${k.id}','meta',this.value); refreshIndicadores()"></td>
      <td><input value="${esc(k.realizado)}" oninput="setInd('${k.id}','realizado',this.value); refreshIndicadores()"></td>
      <td>${pct}</td>
      <td><button class="icon-btn" onclick="delInd('${k.id}')" title="Remover">✕</button></td>
    </tr>`;
  }).join('');
  document.getElementById('tbody-plano').innerHTML = (unit.plano||[]).map(a => `
    <tr>
      <td><input value="${esc(a.acao)}" placeholder="Ação" oninput="setPlano('${a.id}','acao',this.value)"></td>
      <td><input value="${esc(a.responsavel)}" placeholder="Responsável" oninput="setPlano('${a.id}','responsavel',this.value)"></td>
      <td><input type="date" value="${esc(a.prazo)}" onchange="setPlano('${a.id}','prazo',this.value)"></td>
      <td>${statusSelect(a.status, `setPlano('${a.id}','status',this.value,true)`)}</td>
      <td><button class="icon-btn" onclick="delPlano('${a.id}')" title="Remover">✕</button></td>
    </tr>`).join('');
  updateProgress();
}
function refreshIndicadores(){ renderEstrategia(); }

function touch(){ dirty = true; setSave('warn','Salvando…'); scheduleSave(); }
function setItem(kind,id,field,val,rerender){
  const it = (unit[kind]||[]).find(x=>x.id===id); if(!it) return;
  it[field]=val; touch(); if(rerender) renderAll();
}
function setConv(id,field,val,rerender){
  const p = (unit.conversas||[]).find(x=>x.id===id); if(!p) return;
  p[field]=val; touch(); if(rerender) renderAll();
}
function setInd(id,field,val){ const k=(unit.indicadores||[]).find(x=>x.id===id); if(!k) return; k[field]=val; touch(); }
function setPlano(id,field,val,rerender){ const a=(unit.plano||[]).find(x=>x.id===id); if(!a) return; a[field]=val; touch(); if(rerender) renderAll(); }

function addAlinhamento(){ unit.alinhamento.push({id:uid(),label:'',status:'pendente',obs:''}); touch(); renderAlinhamento(); }
function delItem(kind,id){ unit[kind] = unit[kind].filter(x=>x.id!==id); touch(); renderAll(); }
function addInfra(){ unit.infra.push({id:uid(),label:'',status:'pendente',obs:''}); touch(); renderInfra(); }
function addPessoa(){ unit.conversas.push({id:uid(),nome:'',cargo:'',data:'',status:'pendente',notas:''}); touch(); renderConversas(); }
function delConv(id){ unit.conversas = unit.conversas.filter(x=>x.id!==id); touch(); renderConversas(); }
function addIndicador(){ unit.indicadores.push({id:uid(),nome:'',meta:'',realizado:''}); touch(); renderEstrategia(); }
function delInd(id){ unit.indicadores = unit.indicadores.filter(x=>x.id!==id); touch(); renderEstrategia(); }
function addAcao(){ unit.plano.push({id:uid(),acao:'',responsavel:'',prazo:'',status:'pendente'}); touch(); renderEstrategia(); }
function delPlano(id){ unit.plano = unit.plano.filter(x=>x.id!==id); touch(); renderEstrategia(); }

['unitCode','unitLeader','unitManager'].forEach(id => {
  document.getElementById(id).addEventListener('input', e => {
    const f = {unitCode:'code', unitLeader:'leader', unitManager:'manager'}[id];
    unit[f] = e.target.value; touch(); renderUnitSelect();
  });
});
document.getElementById('unitDate').addEventListener('change', e => { unit.date = e.target.value; touch(); });
document.getElementById('execSummary').addEventListener('input', e => { unit.summary = e.target.value; touch(); });
document.getElementById('expectativas').addEventListener('input', e => { unit.expectativas = e.target.value; touch(); });
['forcas','fraquezas','oportunidades','ameacas'].forEach(id => {
  document.getElementById(id).addEventListener('input', e => { unit[id] = e.target.value; touch(); });
});

function scheduleSave(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveNow(), 700);
}
async function saveNow(){
  unit.updatedAt = new Date().toISOString();
  state.units[code] = unit;
  persistLocal();
  if(!apiUrl()){ setSave('ok','Salvo neste navegador'); return; }
  try {
    const ok = await apiPost({ action:'saveUnit', key: code, unit });
    if(ok){ dirty = false; setSave('ok','Salvo na planilha'); }
    else setSave('bad','Erro ao salvar');
  } catch(e){ setSave('bad','Sem conexão'); }
}
function setSave(kind, text){
  document.getElementById('saveDot').className = 'dot ' + kind;
  document.getElementById('saveText').textContent = text;
}
window.addEventListener('beforeunload', () => { if(dirty && apiUrl()){ navigator.sendBeacon && navigator.sendBeacon(apiUrl(), JSON.stringify({action:'saveUnit', key: code, unit})); } });

function calcProgress(items){
  const valid = (items||[]).filter(x => x.status !== 'na');
  if(valid.length === 0) return 0;
  return Math.round(valid.filter(x => x.status === 'concluido').length / valid.length * 100);
}
function updateProgress(){
  const pAlinh = calcProgress(unit.alinhamento);
  const pConv = calcProgress(unit.conversas);
  const indFeitos = (unit.indicadores||[]).map(k => ({ status: String(k.realizado||'').trim() ? 'concluido' : 'pendente' }));
  const pEstr = calcProgress((unit.plano||[]).concat(indFeitos));
  const pInfra = calcProgress(unit.infra);

  [['alinhamento',pAlinh],['conversas',pConv],['estrategia',pEstr],['infra',pInfra]].forEach(([k,v]) => {
    const bar = document.getElementById('bar-'+k), lbl = document.getElementById('lbl-'+k);
    if(bar) bar.style.width = v + '%';
    if(lbl) lbl.textContent = v + '%';
    const pct = document.getElementById('pct-'+k); if(pct) pct.textContent = v + '%';
  });

  const pGeral = Math.round((pAlinh+pConv+pEstr+pInfra)/4);
  const convDone = (unit.conversas||[]).filter(x=>x.status==='concluido').length;
  const convTotal = (unit.conversas||[]).length;
  const infraOk = (unit.infra||[]).filter(x=>x.status==='concluido').length;
  const infraTotal = (unit.infra||[]).filter(x=>x.status!=='na').length;

  document.getElementById('kpiGrid').innerHTML = `
    <div class="kpi"><div class="label">Progresso geral</div><div class="value">${pGeral}%</div><div class="sub">média dos 4 pilares</div></div>
    <div class="kpi"><div class="label">Conversas 1:1</div><div class="value">${convDone}<span style="font-size:15px;color:#9ca3af">/${convTotal}</span></div><div class="sub">colaboradores conversados</div></div>
    <div class="kpi"><div class="label">Infraestrutura</div><div class="value">${infraOk}<span style="font-size:15px;color:#9ca3af">/${infraTotal}</span></div><div class="sub">itens concluídos</div></div>
    <div class="kpi"><div class="label">Alinhamento</div><div class="value">${pAlinh}%</div><div class="sub">pontos acordados</div></div>`;

  document.getElementById('pillarProgress').innerHTML = [
    ['Alinhamento de expectativa', pAlinh], ['Conversa individual', pConv],
    ['Mapeamento estratégico', pEstr], ['Infraestrutura', pInfra]
  ].map(([label,val]) => `
    <div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;font-size:13.5px;font-weight:600;margin-bottom:4px"><span>${label}</span><span>${val}%</span></div>
      <div class="bar"><i style="width:${val}%"></i></div>
    </div>`).join('');
}

document.getElementById('tabs').addEventListener('click', e => {
  const btn = e.target.closest('button[data-tab]'); if(!btn) return;
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('section.panel').forEach(p=>p.classList.remove('active'));
  document.getElementById('panel-'+btn.dataset.tab).classList.add('active');
});

function openNewUnit(){ document.getElementById('dlgNew').showModal(); }
async function createUnit(){
  const c = document.getElementById('newCode').value.trim();
  if(!c){ toast('Informe o código da unidade'); return; }
  const key = c.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  if(state.units[key]){ toast('Essa unidade já existe'); return; }
  const u = newUnitData(state.config);
  u.code = c;
  u.leader = document.getElementById('newLeader').value.trim();
  u.manager = document.getElementById('newManager').value.trim();
  u.date = document.getElementById('newDate').value;
  state.units[key] = u; code = key; unit = u;
  document.getElementById('dlgNew').close();
  document.getElementById('newCode').value = ''; document.getElementById('newLeader').value = '';
  document.getElementById('newManager').value = ''; document.getElementById('newDate').value = '';
  persistLocal(); renderAll(); await saveNow();
}

async function saveAsDefault(kind){
  if(kind === 'alinhamento') state.config.alinhamento = unit.alinhamento.map(x=>x.label).filter(Boolean);
  if(kind === 'infra') state.config.infra = unit.infra.map(x=>x.label).filter(Boolean);
  if(kind === 'indicadores') state.config.indicadores = unit.indicadores.map(x=>x.nome).filter(Boolean);
  persistLocal();
  if(apiUrl()){
    const ok = await apiPost({ action:'saveConfig', config: state.config });
    toast(ok ? 'Padrão salvo na planilha' : 'Padrão salvo neste navegador');
  } else toast('Padrão salvo neste navegador');
}

function openSettings(){
  document.getElementById('apiUrlInput').value = apiUrl();
  document.getElementById('dlgSettings').showModal();
}
async function saveSettings(){
  const v = document.getElementById('apiUrlInput').value.trim();
  if(v) localStorage.setItem('anu_api', v); else localStorage.removeItem('anu_api');
  document.getElementById('dlgSettings').close();
  toast(v ? 'Sincronização configurada' : 'Modo local');
  await boot();
}

function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(()=>t.classList.remove('show'), 1800);
}

function exportJSON(){
  const blob = new Blob([JSON.stringify({ config: state.config, units: state.units }, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = (unit.code || 'unidade') + '-acompanhamento.json';
  a.click();
  URL.revokeObjectURL(url);
  toast('Arquivo exportado');
}
function importJSON(ev){
  const file = ev.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if(parsed.units){
        Object.assign(state.units, parsed.units);
        if(parsed.config) state.config = parsed.config;
        persistLocal();
        unit = state.units[code] || Object.values(state.units)[0];
        code = Object.keys(state.units).find(k => state.units[k] === unit);
        renderAll();
        saveNow();
        toast('Dados importados');
      } else toast('Arquivo inválido');
    } catch(err){ toast('Arquivo inválido'); }
  };
  reader.readAsText(file);
  ev.target.value = '';
}

boot();
