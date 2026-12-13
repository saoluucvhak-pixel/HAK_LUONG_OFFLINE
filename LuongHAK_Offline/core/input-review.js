(function(root){
  'use strict';
  var node=typeof module!=='undefined'&&module.exports,V=node?require('./validate.js'):root.HAKCore.validate;
  var tables=['chamcong','sanluong','bandam'];
  function mode(r){return r['Mã NV']?'direct':'team';}
  function rows(db,table,period,kind){return (db[table]||[]).filter(function(r){return V.rowPeriod(table,r)===period&&(table!=='bandam'||mode(r)===kind);});}
  function entry(db,table,period,kind){return (db._inputReviews||[]).find(function(r){return r.table===table&&r.period===period&&r.kind===(kind||'');});}
  // v2.1.54: so theo KHÓA ỔN ĐỊNH — mỗi dòng → JSON với key sắp xếp (bỏ ô undefined/null/""), so như TẬP dòng (không phụ thuộc thứ tự).
  // Đổi thứ tự cột/key hoặc sắp xếp lại dòng không làm hiện "Nháp" giả; đổi giá trị, thêm/xóa dòng (kể cả dòng lặp) vẫn là Nháp.
  function canon(r){if(r===null||typeof r!=='object')return JSON.stringify(r===undefined?null:r);if(Array.isArray(r))return '['+r.map(canon).join(',')+']';return '{'+Object.keys(r).filter(function(k){var v=r[k];return v!==undefined&&v!==null&&v!=='';}).sort().map(function(k){return JSON.stringify(k)+':'+canon(r[k]);}).join(',')+'}';}
  function bag(list){var m=new Map();(list||[]).forEach(function(r){var k=canon(r);m.set(k,(m.get(k)||0)+1);});return m;}
  function sameRows(a,b){if((a||[]).length!==(b||[]).length)return false;var m=bag(a),n=bag(b);if(m.size!==n.size)return false;var ok=true;m.forEach(function(c,k){if(n.get(k)!==c)ok=false;});return ok;}
  function changed(db,table,period,kind){if(!db._inputReviews)return false;var e=entry(db,table,period,kind);return !sameRows(rows(db,table,period,kind),e?e.rows:[]);}
  function summary(db, table, period) {
    if (!tables.includes(table)) return [];
    return (table === 'bandam' ? ['team', 'direct'] : ['']).map(function(kind) {
      var current = rows(db, table, period, kind), saved = entry(db, table, period, kind);
      var approved = db._inputReviews ? (saved ? saved.rows : []) : current, counts = new Map();
      approved.forEach(function(r) { var k = canon(r); counts.set(k, (counts.get(k) || 0) + 1); });
      var unchanged = current.reduce(function(n, r) {
        var k = canon(r), left = counts.get(k) || 0;
        if (left) counts.set(k, left - 1);
        return n + (left ? 1 : 0);
      }, 0);
      return { kind: kind, current: current.length, approved: unchanged, draft: current.length - unchanged, previousOnly: approved.length - unchanged };
    });
  }
  function approve(db,table,period,kind,user){
    if(tables.indexOf(table)<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Bảng hoặc kỳ không hợp lệ');
    if(table==='bandam'&&['direct','team'].indexOf(kind)<0)throw Error('Chọn loại phân bổ bơm dăm');
    var e=entry(db,table,period,kind);if(!rows(db,table,period,kind).length){if(e)db._inputReviews.splice(db._inputReviews.indexOf(e),1);db.schemaVersion=Math.max(5,db.schemaVersion||0);return;}if(!e){e={table:table,period:period,kind:kind||''};db._inputReviews.push(e);}
    e.rows=JSON.parse(JSON.stringify(rows(db,table,period,kind)));e.user=user||'';e.at=new Date().toISOString();db.schemaVersion=Math.max(5,db.schemaVersion||0);
  }
  // Dữ liệu đã dùng ở bản cũ được giữ là đã lưu. Chỉ chuyển một lần, trước mọi chỉnh sửa/nhập mới.
  function initialize(db){if(db._inputReviews!==undefined)return;db._inputReviews=[];tables.forEach(function(t){var seen={};(db[t]||[]).forEach(function(r){var p=V.rowPeriod(t,r),k=t==='bandam'?mode(r):'';if(p&&!seen[p+'|'+k]){seen[p+'|'+k]=true;approve(db,t,p,k,'Chuyển từ bản cũ');}});});db.schemaVersion=Math.max(5,db.schemaVersion||0);}
  function pending(db,period){var periods=[period];(db.sl_chuyenky||[]).forEach(function(r){if(r.target===period)periods.push(r.source);});var out=[];periods.filter(function(p,i,a){return a.indexOf(p)===i;}).forEach(function(p){tables.forEach(function(t){(t==='bandam'?['team','direct']:['']).forEach(function(k){if(changed(db,t,p,k))out.push({table:t,period:p,kind:k});});});});return out;}
  function message(db,period){return pending(db,period).map(function(r){return ({chamcong:'Chấm công',sanluong:'Sản lượng',bandam:'Ban dăm xuất hàng'})[r.table]+(r.kind==='team'?' theo tổ':r.kind==='direct'?' trực tiếp':'')+' kỳ '+r.period;}).join('; ');}
  function assertReady(db,period){(node?require('./input-safety.js'):root.HAKCore.inputSafety).assertPeriod(db,period);validate(db);var m=message(db,period);if(m)throw Error('Còn dữ liệu Nháp: '+m+'. Mở bảng và bấm Lưu để tính lương.');}
  function validate(db){if(db._inputReviews===undefined){if(db.schemaVersion>=5)throw Error('Thiếu trạng thái lưu nhập liệu');return;}if(!Array.isArray(db._inputReviews)||!(db.schemaVersion>=5))throw Error('Trạng thái lưu nhập liệu sai cấu trúc');var seen={};db._inputReviews.forEach(function(r){if(!r||tables.indexOf(r.table)<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.period)||!Array.isArray(r.rows)||(r.table==='bandam'?['team','direct'].indexOf(r.kind)<0:r.kind!=='')||r.rows.some(function(x){return !x||V.rowPeriod(r.table,x)!==r.period||(r.table==='bandam'&&mode(x)!==r.kind);}))throw Error('Bản xác nhận nhập liệu không hợp lệ');var k=r.table+'|'+r.period+'|'+r.kind;if(seen[k])throw Error('Trùng bản xác nhận nhập liệu');seen[k]=true;});}
  function assertValid(db,table,period,kind){var bad=(node?require('./input-safety.js'):root.HAKCore.inputSafety).issues(db,table,period);if(bad.length)throw Error(bad.join('; '));rows(db,table,period,kind).forEach(function(r,i){var label='Dòng '+(i+1)+': ';if(table==='chamcong'){if(!(db.nhanvien||[]).some(function(n){return n['Mã NV']===r['Mã NV'];}))throw Error(label+'Mã NV không có trong Nhân sự');for(var day=1;day<=31;day++){var k=('0'+day).slice(-2),v=V.dayCell(k,r[k],period);if(v.error)throw Error(label+v.error);}}else{if(!r['Phiếu cân']||!V.normDate(r['Ngày cân'])||!(V.parseMoney(r['KL hàng (Tấn)'])>0))throw Error(label+'cần số phiếu, ngày cân và số lượng lớn hơn 0');if(r['Mã NV']){if(!(db.nhanvien||[]).some(function(n){return n['Mã NV']===r['Mã NV'];}))throw Error(label+'Mã NV không có trong Nhân sự');}else if(!r['Mã phòng ban'])throw Error(label+'chưa chọn tổ');}});}
  function pendingRowCount(item) {
    return Math.max(item.draft || 0, item.previousOnly || 0);
  }
  function statusLabel(db, table, period, kind) {
    var counts = summary(db, table, period).filter(function (item) { return !kind || item.kind === kind; });
    if (!counts.some(function (item) { return item.current || item.previousOnly; })) return 'Chưa có dữ liệu trong kỳ';
    if (!counts.some(function (item) { return item.draft || item.previousOnly; })) return 'Đã lưu để tính lương · kỳ chưa chốt';
    return 'Nháp · dữ liệu hiện hành · ' + counts.map(function (item) {
      var prefix = item.kind === 'team' ? 'Theo tổ: ' : item.kind === 'direct' ? 'Trực tiếp: ' : '';
      return prefix + item.approved + ' dòng đã lưu giữ nguyên, ' + pendingRowCount(item) + ' dòng chưa lưu để tính lương (đã sửa/thêm/xóa)';
    }).join(' · ');
  }
  var api={initialize:initialize,approve:approve,changed:changed,pending:pending,message:message,assertReady:assertReady,assertValid:assertValid,validate:validate,summary:summary,statusLabel:statusLabel,rows:rows,mode:mode,canon:canon,sameRows:sameRows};if(node)module.exports=api;else root.HAKCore.inputReview=api;
})(typeof window!=='undefined'?window:this);
