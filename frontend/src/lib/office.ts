import { strToU8, zipSync } from "fflate";
const xml = (text: string) =>
  text
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const ns = "http://schemas.openxmlformats.org/";
const rel = ns + "officeDocument/2006/relationships";
const relations = (type: string, path: string) =>
  `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${path}"/></Relationships>`;
function pack(main: string, types: Record<string, string>, files: Record<string, string>) {
  const mime = "application/vnd.openxmlformats-officedocument.";
  const content = `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>${Object.entries(
    types,
  )
    .map(([file, type]) => `<Override PartName="/${file}" ContentType="${mime}${type}+xml"/>`)
    .join("")}</Types>`;
  const entries = { "[Content_Types].xml": content, "_rels/.rels": relations("officeDocument", main), ...files };
  return zipSync(Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, strToU8(value)])));
}
export function word(text: string) {
  const paragraphs = text
    .split("\n")
    .map(
      (line, i) =>
        `<w:p><w:r><w:rPr>${i ? "" : '<w:b/><w:color w:val="154476"/>'}<w:sz w:val="${i ? 24 : 30}"/></w:rPr><w:t xml:space="preserve">${xml(line)}</w:t></w:r></w:p>`,
    )
    .join("");
  return pack(
    "word/document.xml",
    { "word/document.xml": "wordprocessingml.document.main" },
    {
      "word/document.xml": `<w:document xmlns:w="${ns}wordprocessingml/2006/main"><w:body>${paragraphs}</w:body></w:document>`,
    },
  );
}
export function excel(data: (string | number)[][]) {
  const sheet = ns + "spreadsheetml/2006/main";
  const rows = data
    .map(
      (row, i) =>
        `<row r="${i + 1}">${row.map((v) => (typeof v === "number" ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t>${xml(v)}</t></is></c>`)).join("")}</row>`,
    )
    .join("");
  return pack(
    "xl/workbook.xml",
    { "xl/workbook.xml": "spreadsheetml.sheet.main", "xl/worksheets/sheet1.xml": "spreadsheetml.worksheet" },
    {
      "xl/workbook.xml": `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="TN Drive" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": relations("worksheet", "worksheets/sheet1.xml"),
      "xl/worksheets/sheet1.xml": `<worksheet xmlns="${sheet}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="36" customWidth="1"/><col min="2" max="15" width="24" customWidth="1"/></cols><sheetData>${rows}</sheetData></worksheet>`,
    },
  );
}
export function saveOffice(name: string, bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Hai trang bảng công. Giữ nguyên excel() cho các báo cáo cũ.
export function attendanceWorkbook(summary: (string | number)[][], detail: (string | number)[][]) {
  const sheet = ns + "spreadsheetml/2006/main";
  const worksheet = (data: (string | number)[][]) => {
    const cols = data[0].map((h,i) => {
      const width = Math.max(14,Math.min(44,data.reduce((w,r) => Math.max(w,String(r[i]).length + 4), String(h).length + 6)));
      return `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`;
    }).join("");
    const rows = data.map((r,i) => {
      const cells = r.map(v => typeof v === "number"
        ? `<c s="${Number.isInteger(v) ? 0 : 2}"><v>${v}</v></c>`
        : `<c s="${i ? 0 : 1}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join("");
      return `<row r="${i+1}" ht="${i ? 20 : 28}" customHeight="1">${cells}</row>`;
    }).join("");
    const last = String.fromCharCode(64 + data[0].length);
    return `<worksheet xmlns="${sheet}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData><autoFilter ref="A1:${last}${data.length}"/></worksheet>`;
  };
  return pack("xl/workbook.xml", {
    "xl/workbook.xml": "spreadsheetml.sheet.main",
    "xl/styles.xml": "spreadsheetml.styles",
    "xl/worksheets/sheet1.xml": "spreadsheetml.worksheet",
    "xl/worksheets/sheet2.xml": "spreadsheetml.worksheet",
  }, {
    "xl/workbook.xml": `<workbook xmlns="${sheet}" xmlns:r="${rel}"><sheets><sheet name="Tổng hợp" sheetId="1" r:id="rId1"/><sheet name="Chi tiết ca" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${ns}package/2006/relationships">
      <Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>
      <Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/>
      <Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/>
    </Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${sheet}">
      <numFmts count="1"><numFmt numFmtId="164" formatCode="0.00##"/></numFmts>
      <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF174E88"/><bgColor indexed="64"/></patternFill></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="3"><xf xfId="0" numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf xfId="0" numFmtId="0" fontId="1" fillId="2" borderId="0" applyFill="1" applyFont="1"><alignment vertical="center"/></xf><xf xfId="0" numFmtId="164" fontId="0" fillId="0" borderId="0" applyNumberFormat="1"/></cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`,
    "xl/worksheets/sheet1.xml": worksheet(summary),
    "xl/worksheets/sheet2.xml": worksheet(detail),
  });
}
