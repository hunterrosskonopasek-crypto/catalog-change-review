/* Local, macro-free Excel snapshot for HWCRecheck.mapped results.
 * Use inline text for every source value, including numeric-looking IDs.
 * No upload, external relationships, formulas, embedded links or file names.
 */
(function(factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else window.HWCExcel = factory();
})(function() {
  'use strict';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const enc = new TextEncoder();
  const limit = 'Use the HTML report for large reviews. Excel export supports 10,000 findings and 32 MB of worksheet data.';
  const crc = Array.from({length:256},(_,x)=>{
    for(let j=0;j<8;j++) x=(x>>>1)^((x&1)?0xedb88320:0);
    return x;
  });
  // STORE only. All entries have fixed ASCII names and bounded lengths.
  function zip(files) {
    const blocks=[], index=[];
    let offset=0, indexSize=0;
    function header(length, signature) {
      const data=new DataView(new ArrayBuffer(length));
      data.setUint32(0,signature,true);
      return data;
    }
    for (const [name,bytes] of files) {
      const path=enc.encode(name);
      let sum=0xffffffff;
      for(const b of bytes) sum=crc[(sum^b)&255]^(sum>>>8);
      const local=header(30,0x04034b50);
      local.setUint16(4,20,true);
      local.setUint16(12,33,true); // 1980-01-01
      local.setUint32(14,~sum,true);
      local.setUint32(18,bytes.length,true);
      local.setUint32(22,bytes.length,true);
      local.setUint16(26,path.length,true);
      const entry=header(46,0x02014b50);
      entry.setUint16(4,20,true);
      new Uint8Array(entry.buffer).set(new Uint8Array(local.buffer,4),6);
      entry.setUint32(42,offset,true);
      blocks.push(local,path,bytes);
      index.push(entry,path);
      offset+=30+path.length+bytes.length;
      indexSize+=46+path.length;
    }
    const end=header(22,0x06054b50);
    end.setUint16(8,files.length,true);
    end.setUint16(10,files.length,true);
    end.setUint32(12,indexSize,true);
    end.setUint32(16,offset,true);
    return new Blob([...blocks,...index,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  function literal(s) {
    // Protect Excel's reserved character syntax, including overlapping escapes.
    return s.replace(/_(?=x[0-9a-f]{4}_)/gi,'_x005F_').replace(/&/g,'&amp;')
      .replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\r/g,'&#13;');
  }
  const fills=['173F38','EEF5F2','D6F5E5','FFEDD0','FBD9CB','EAF2FF'];
  const styles=xml+'<styleSheet xmlns="'+ns+'"><fonts count="2">'+
    '<font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>'+
    '<fills count="8"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
    fills.map(rgb=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+rgb+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+
    '</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="7">'+[0,2,3,4,5,6,7].map(fill=>'<xf numFmtId="0" fontId="'+(fill===2?1:0)+'" fillId="'+fill+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const letter=i=>String.fromCharCode(65+i);
  function worksheet(rows,widths,frozen,filter,review=false) {
    const start=letter(frozen)+'2';
    const parts=[xml,'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0" showGridLines="0">'+
      '<pane xSplit="'+frozen+'" ySplit="1" topLeftCell="'+start+'" activePane="bottomRight" state="frozen"/>'+
      '</sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'];
    let length=0;
    rows.forEach((row,i)=>{
      let cells='';
      row.forEach((v,j)=>{
        let style=i===0?1:i%2?2:0;
        if(review && i) {
          if(!j) style={'Cleared':3,'Still open':4,'New':5}[v];
          if(j>=11) style=6;
        }
        const value=typeof v==='number'?'<v>'+v+'</v>':'<is><t xml:space="preserve">'+literal(v)+'</t></is>';
        cells+='<c r="'+letter(j)+(i+1)+'" s="'+style+'" t="'+(typeof v==='number'?'n':'inlineStr')+'">'+value+'</c>';
      });
      length+=cells.length;
      if(length>32000000) throw Error(limit);
      parts.push('<row r="'+(i+1)+'" ht="'+(!i?32:review?42:48)+'" customHeight="1">'+cells+'</row>');
    });
    parts.push('</sheetData>');
    if(filter && rows.length>1) parts.push('<autoFilter ref="A1:'+letter(widths.length-1)+rows.length+'"/>');
    if(review && rows.length>1) {
      parts.push('<dataValidations count="2">');
      for (const [col,choices] of [['L','High,Medium,Low'],['N','Needs review,Correct source,Correct import,Intentional,Verified']]) {
        parts.push('<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="'+col+'2:'+col+rows.length+'"><formula1>"'+choices+'"</formula1></dataValidation>');
      }
      parts.push('</dataValidations>');
    }
    parts.push('</worksheet>');
    const bytes=enc.encode(parts.join(''));
    if(bytes.length>32000000) throw Error(limit);
    return bytes;
  }
  function workbook(r,example=false) {
    if(!r || !r.mapping || r.issues.length!==r.first+r.added || r.first!==r.open+r.cleared ||
        r.corrected!==r.open+r.added) throw Error('Run the comparison again before exporting.');
    if(r.issues.length>10000) throw Error(limit);
    const notes=[
      ['Hunter & Co.',example?'Fictional example • Import recheck':'Private import recheck'],
      ['Start here','On Findings, start with new and open issues. Assign a reviewer and priority in the blue columns. Save a private copy with your notes.'],
      ['Original records',r.rows],['First findings',r.first],['Cleared',r.cleared],['Still open',r.open],['New',r.added],['Needs review',r.corrected],
      ['Record numbers','Count data records from 1 after the header, skipping blank lines. A dash means the record was absent. See Column map for the exact headings.'],
      ['Reading the fields','Blank values are empty text. The (record) field describes a whole row. For missing rows, check the three record numbers before interpreting any values.'],
      ['Review limits','Counts reflect this comparison. Editing the workbook does not change them or update the browser. A match cannot confirm that the original was complete.'],
      ['Privacy','This file contains IDs and values. Keep it with your team. Quote requests from the page contain counts only.']
    ];
    const rows=[['Result','ID 1','ID 2','Field','Original','First import','Correction','Original record','First record','Corrected record','Change','Priority','Reviewer','Decision','Notes']];
    for(const [status,label] of [['new','New'],['open','Still open'],['cleared','Cleared']]) {
      for(const item of r.issues) {
        if(item.status!==status) continue;
        const pair=r.keys.length===2?JSON.parse(item.id):[item.id,''];
        const type=item.field!=='(record)'?'Field':item.positions[0]===null?'Extra record':'Missing record';
        rows.push([label,...pair,item.field,item.expected,item.before,item.after,
          ...item.positions.map(n=>n===null?'–':n),type,'','','','']);
      }
    }
    if(rows.length!==r.issues.length+1) throw Error('Review incomplete. Use the HTML report.');
    const map=[['Use','Original','First import','Correction'],...r.mapping.map(m=>[m.key?'ID '+m.key:'Compare',m.source,m.first,m.corrected])];
    const names=['Read me','Findings','Column map'];
    const types=['workbook','styles','worksheets/sheet1','worksheets/sheet2','worksheets/sheet3'];
    const root=xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    const files=[
      ['[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
        types.map((f,i)=>'<Override PartName="/xl/'+f+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+(['sheet.main','styles'][i]||'worksheet')+'+xml"/>').join('')+'</Types>'],
      ['_rels/.rels',root+'<Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml',xml+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+
        names.map((s,i)=>'<sheet name="'+s+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels',root+['worksheets/sheet1','worksheets/sheet2','worksheets/sheet3','styles'].map((s,i)=>
        '<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+(i===3?'styles':'worksheet')+'" Target="'+s+'.xml"/>').join('')+'</Relationships>'],
      ['xl/styles.xml',styles]
    ].map(([path,body])=>[path,enc.encode(body)]);
    files.push(['xl/worksheets/sheet1.xml',worksheet(notes,[26,96],1,false)],
      ['xl/worksheets/sheet2.xml',worksheet(rows,[17,19,19,21,22,22,22,15,15,15,20,15,20,23,42],3,true,true)],
      ['xl/worksheets/sheet3.xml',worksheet(map,[17,32,32,32],1,true)]);
    return zip(files);
  }
  return Object.freeze({workbook});
});
