/**
 * Backend de sincronizacao do app "Acompanhamento Nova Unidade".
 * Planilha: 1xPckJ70NRHzzXpA11LBaK1h8A5Y-A1RDx4lraOeeHag
 *
 * COMO PUBLICAR (uma vez):
 *  1. Abra a planilha > Extensoes > Apps Script.
 *  2. Apague o conteudo e cole este arquivo inteiro. Salve.
 *  3. Implantar > Nova implantacao > Tipo: App da Web
 *     Executar como: Eu | Quem pode acessar: Qualquer pessoa
 *  4. Copie a URL .../exec e cole no app, no botao "Ajustes".
 */

const SPREADSHEET_ID = '1xPckJ70NRHzzXpA11LBaK1h8A5Y-A1RDx4lraOeeHag';
const SHEET_DATA = 'Dados';
const SHEET_SUMMARY = 'Unidades';
const SHEET_CFG = { alinhamento: 'Alinhamento', infra: 'Infraestrutura', indicadores: 'Indicadores' };

function ss_(){ return SpreadsheetApp.openById(SPREADSHEET_ID); }

function doGet(e){
  const action = (e.parameter.action || 'all');
  if(action === 'all') return jsonOut({ ok:true, config: readConfig_(), units: readUnits_() });
  return jsonOut({ ok:false, error:'acao desconhecida' });
}

function doPost(e){
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if(body.action === 'saveUnit'){
      writeUnit_(body.key, body.unit);
      writeSummary_();
      return jsonOut({ ok:true });
    }
    if(body.action === 'saveConfig'){
      writeConfig_(body.config);
      return jsonOut({ ok:true });
    }
    return jsonOut({ ok:false, error:'acao desconhecida' });
  } catch(err){
    return jsonOut({ ok:false, error:String(err) });
  }
}

function jsonOut(obj){
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name){
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if(!sh) sh = ss.insertSheet(name);
  return sh;
}

function readUnits_(){
  const sh = sheet_(SHEET_DATA);
  const values = sh.getDataRange().getValues();
  const units = {};
  for(let i = 1; i < values.length; i++){
    const key = values[i][0], raw = values[i][1];
    if(!key || !raw) continue;
    try { units[key] = JSON.parse(raw); } catch(err){}
  }
  return units;
}

function writeUnit_(key, unit){
  const sh = sheet_(SHEET_DATA);
  const values = sh.getDataRange().getValues();
  const row = values.findIndex(r => r[0] === key) + 1;
  const payload = JSON.stringify(unit);
  if(row > 0) sh.getRange(row, 2).setValue(payload);
  else sh.appendRow([key, payload]);
}

function readList_(name){
  const sh = ss_().getSheetByName(name);
  if(!sh) return [];
  const values = sh.getDataRange().getValues();
  const out = [];
  for(let i = 0; i < values.length; i++){
    const v = String(values[i][0] || '').trim();
    if(v && v.toLowerCase() !== 'item') out.push(v);
  }
  return out;
}

function readConfig_(){
  const sh = sheet_(SHEET_DATA);
  const values = sh.getDataRange().getValues();
  let cfg = null;
  for(let i = 1; i < values.length; i++){
    if(values[i][0] === 'config' && values[i][1]){
      try { cfg = JSON.parse(values[i][1]); } catch(err){}
    }
  }
  const fromSheets = {
    alinhamento: readList_(SHEET_CFG.alinhamento),
    infra: readList_(SHEET_CFG.infra),
    indicadores: readList_(SHEET_CFG.indicadores)
  };
  return {
    alinhamento: fromSheets.alinhamento.length ? fromSheets.alinhamento : ((cfg && cfg.alinhamento) || []),
    infra: fromSheets.infra.length ? fromSheets.infra : ((cfg && cfg.infra) || []),
    indicadores: fromSheets.indicadores.length ? fromSheets.indicadores : ((cfg && cfg.indicadores) || [])
  };
}

function writeConfig_(cfg){
  const sh = sheet_(SHEET_DATA);
  const values = sh.getDataRange().getValues();
  const row = values.findIndex(r => r[0] === 'config') + 1;
  const payload = JSON.stringify(cfg || {});
  if(row > 0) sh.getRange(row, 2).setValue(payload);
  else sh.appendRow(['config', payload]);
  writeList_(SHEET_CFG.alinhamento, cfg && cfg.alinhamento);
  writeList_(SHEET_CFG.infra, cfg && cfg.infra);
  writeList_(SHEET_CFG.indicadores, cfg && cfg.indicadores);
}

function writeList_(name, arr){
  if(!arr || !arr.length) return;
  const sh = sheet_(name);
  sh.clear();
  sh.appendRow(['Item']);
  arr.forEach(label => sh.appendRow([label]));
}

function pct_(items){
  const valid = (items || []).filter(x => x && x.status !== 'na');
  if(!valid.length) return 0;
  return Math.round(valid.filter(x => x.status === 'concluido').length / valid.length * 100);
}

/** Aba "Unidades": resumo legivel, uma linha por unidade, para leitura rapida no celular. */
function writeSummary_(){
  const sh = sheet_(SHEET_SUMMARY);
  const units = readUnits_();
  const rows = [['codigo','lider','gestor','inauguracao','progresso_geral','alinhamento','conversas','infraestrutura','atualizado_em']];
  Object.keys(units).sort().forEach(k => {
    const u = units[k];
    const a = pct_(u.alinhamento), c = pct_(u.conversas), i = pct_(u.infra);
    const ind = (u.indicadores || []).map(x => ({ status: String(x.realizado || '').trim() ? 'concluido' : 'pendente' }));
    const e = pct_((u.plano || []).concat(ind));
    rows.push([u.code || k, u.leader || '', u.manager || '', u.date || '', Math.round((a+c+e+i)/4) + '%', a + '%', c + '%', i + '%', u.updatedAt || '']);
  });
  sh.clear();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
}
