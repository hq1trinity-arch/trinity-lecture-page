/**
 * TRINITY ONE 업적 관리: 구글 시트 저장소
 *
 * 이 코드는 구글 시트의 [확장 프로그램 > Apps Script]에 붙여넣어 씁니다.
 * 업적 관리 화면(trinityone.co.kr/tools/perf/)이 보내는 요청을 받아 시트에 읽고 씁니다.
 * 비밀번호는 코드에 적지 않고 시트의 "설정" 탭 B1(입력용), B2(열람용) 칸에서 읽습니다.
 */

var SCHEMA = {
  members: {
    tab: '구성원',
    keys: ['id', 'name', 'role', 'job', 'incaNo', 'joinDate', 'leftDate', 'parentId', 'branch', 'codes', 'countIn', 'order'],
    labels: ['ID', '이름', '직책', '직업', '인카 사번', '위촉날짜', '해촉날짜', '상위자 ID', '지점명', '원수사 코드', '인원 포함', '순서']
  },
  contracts: {
    tab: '계약',
    keys: ['id', 'date', 'memberId', 'contractor', 'insured', 'policyNo', 'amount', 'insurer', 'product', 'status', 'savedAt'],
    labels: ['ID', '계약날짜', '설계사 ID', '계약자명', '피보험자', '증번', '금액', '보험사', '상품명', '승인여부', '입력시각'],
    withName: true
  },
  lapses: {
    tab: '실효',
    keys: ['id', 'date', 'memberId', 'contractor', 'insured', 'policyNo', 'amount', 'insurer', 'product', 'state', 'memo', 'savedAt'],
    labels: ['ID', '실효일', '설계사 ID', '계약자명', '피보험자', '증번', '금액', '보험사', '상품명', '상태', '메모', '입력시각'],
    withName: true
  },
  forecasts: {
    tab: '예상계약',
    keys: ['id', 'date', 'memberId', 'ctp', 'amount', 'insurer', 'product', 'done', 'memo', 'savedAt'],
    labels: ['ID', '계약예정일', '담당 FA ID', '계피', '월납', '보험사', '상품명', '체결여부', '특이사항', '입력시각'],
    withName: true
  },
  goals: {
    tab: '목표',
    keys: ['id', 'amount'],
    labels: ['월', '목표 금액']
  }
};
// 열람용 비밀번호로도 쓸 수 있는 탭 (지점장이 직접 고치는 자료)
var VIEW_WRITABLE = { forecasts: true };
var SETTINGS_TAB = '설정';
var NUMBER_KEYS = { amount: true, order: true };

/** 처음 한 번 실행: 탭과 제목 줄을 만든다. 다시 실행해도 기존 자료는 그대로 둔다. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var st = ss.getSheetByName(SETTINGS_TAB);
  if (!st) {
    st = ss.insertSheet(SETTINGS_TAB, 0);
    st.getRange(1, 1, 3, 2).setNumberFormat('@').setValues([
      ['입력용 비밀번호', ''],
      ['열람용 비밀번호', ''],
      ['안내', 'B1, B2 칸에 비밀번호를 적어 주세요. 두 비밀번호는 서로 다르게, 8자 이상으로 정합니다']
    ]);
    st.setColumnWidth(1, 140);
    st.setColumnWidth(2, 420);
  }
  for (var col in SCHEMA) sheetOf_(col);
}

function sheetOf_(col) {
  var def = SCHEMA[col];
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(def.tab);
  if (!sh) {
    sh = ss.insertSheet(def.tab);
    var labels = def.labels.concat(def.withName ? ['설계사명 (참고)'] : []);
    // 날짜와 증번이 숫자나 날짜로 바뀌지 않도록 전체를 텍스트 서식으로 둔다
    sh.getRange(1, 1, sh.getMaxRows(), labels.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, labels.length).setValues([labels]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function width_(col) {
  return SCHEMA[col].keys.length + (SCHEMA[col].withName ? 1 : 0);
}

/** 시트 한 탭을 객체 목록으로 읽는다 */
function readAll_(col) {
  var def = SCHEMA[col];
  var sh = sheetOf_(col);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, def.keys.length).getDisplayValues();
  var out = [];
  for (var r = 0; r < rows.length; r++) {
    if (!rows[r][0]) continue;
    var o = {};
    for (var c = 0; c < def.keys.length; c++) {
      var k = def.keys[c];
      var v = rows[r][c];
      if (NUMBER_KEYS[k]) v = Number(String(v).replace(/[^\d.-]/g, '')) || 0;
      else if (k === 'countIn') v = String(v).toLowerCase() !== 'false';
      else if (k === 'codes') {
        try { v = v ? JSON.parse(v) : []; } catch (e) { v = []; }
      }
      o[k] = v;
    }
    out.push(o);
  }
  return out;
}

/** 수식으로 해석될 수 있는 글자로 시작하면 글자 그대로 저장되게 한다 */
function cell_(v) {
  var s = v === null || v === undefined ? '' : String(v);
  return /^[=+]/.test(s) ? "'" + s : s;
}

function toRow_(col, id, data, names) {
  var def = SCHEMA[col];
  var row = [];
  for (var c = 0; c < def.keys.length; c++) {
    var k = def.keys[c];
    var v = k === 'id' ? id : data[k];
    if (k === 'codes') v = JSON.stringify(v instanceof Array ? v : []);
    else if (k === 'countIn') v = v === false ? 'false' : 'true';
    row.push(cell_(v));
  }
  if (def.withName) row.push(cell_(names[data.memberId] || ''));
  return row;
}

function memberNames_() {
  var names = {};
  var ms = readAll_('members');
  for (var i = 0; i < ms.length; i++) names[ms[i].id] = ms[i].name;
  return names;
}

function findRow_(sh, id) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === String(id)) return i + 2;
  return 0;
}

function writeRow_(sh, rowNo, row) {
  sh.getRange(rowNo, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}

function validId_(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_\-]{1,40}$/.test(id);
}

/** 비밀번호로 권한을 가린다. 틀린 시도가 쌓이면 10분 동안 모두 막는다. */
function roleOf_(pw) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('fails') || 0);
  if (fails >= 20) return 'locked';
  var st = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SETTINGS_TAB);
  var vals = st ? st.getRange(1, 2, 2, 1).getDisplayValues() : [[''], ['']];
  var editPw = String(vals[0][0]).trim();
  var viewPw = String(vals[1][0]).trim();
  pw = String(pw || '').trim();
  if (pw && editPw && pw === editPw) return 'edit';
  if (pw && viewPw && pw === viewPw) return 'view';
  cache.put('fails', String(fails + 1), 600);
  return '';
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return json_({ ok: true, message: 'TRINITY ONE 업적 관리 저장소' });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  var role = roleOf_(req.pw);
  if (role === 'locked') return json_({ ok: false, error: 'locked' });
  if (!role) return json_({ ok: false, error: 'auth' });

  if (req.action === 'load') {
    var data = {};
    for (var col in SCHEMA) data[col] = readAll_(col);
    return json_({ ok: true, role: role, data: data, viewWrite: Object.keys(VIEW_WRITABLE) });
  }

  if (!SCHEMA[req.col]) return json_({ ok: false, error: 'bad_request' });
  if (role !== 'edit' && !(role === 'view' && VIEW_WRITABLE[req.col])) return json_({ ok: false, error: 'view_only' });

  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return json_({ ok: false, error: 'busy' }); }
  try {
    var sh = sheetOf_(req.col);
    var names = SCHEMA[req.col].withName ? memberNames_() : {};
    if (req.action === 'set') {
      if (!validId_(req.id) || !req.data) return json_({ ok: false, error: 'bad_request' });
      var rowNo = findRow_(sh, req.id) || sh.getLastRow() + 1;
      writeRow_(sh, rowNo, toRow_(req.col, req.id, req.data, names));
    } else if (req.action === 'bulk') {
      var items = req.items instanceof Array ? req.items : [];
      if (!items.length || items.length > 500) return json_({ ok: false, error: 'bad_request' });
      var rows = [];
      for (var i = 0; i < items.length; i++) {
        if (!validId_(items[i].id) || !items[i].data) return json_({ ok: false, error: 'bad_request' });
        rows.push(toRow_(req.col, items[i].id, items[i].data, names));
      }
      sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
    } else if (req.action === 'delete') {
      var found = findRow_(sh, req.id);
      if (found) sh.deleteRow(found);
    } else {
      return json_({ ok: false, error: 'bad_request' });
    }
    return json_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}
