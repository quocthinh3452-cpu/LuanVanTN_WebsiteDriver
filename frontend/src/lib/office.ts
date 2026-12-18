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
