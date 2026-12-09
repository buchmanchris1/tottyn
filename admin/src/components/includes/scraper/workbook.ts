const maxXmlBytes = 16 * 1024 * 1024;
const maxDirectoryBytes = 4 * 1024 * 1024;
const footerSize = 22;

interface ZipEntry {
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
}

async function readDirectory(file: Blob) {
  const tailOffset = Math.max(0, file.size - footerSize - 65535);
  const tail = new DataView(await file.slice(tailOffset).arrayBuffer());
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder();
  for (let end = tail.byteLength - footerSize; end >= 0; end--) {
    if (
      tail.getUint32(end, true) !== 0x06054b50 ||
      end + footerSize + tail.getUint16(end + 20, true) !== tail.byteLength
    )
      continue;
    const offset = tail.getUint32(end + 16, true);
    const directorySize = tail.getUint32(end + 12, true);
    const count = tail.getUint16(end + 10, true);
    if (
      tail.getUint16(end + 4, true) !== 0 ||
      tail.getUint16(end + 6, true) !== 0 ||
      tail.getUint16(end + 8, true) !== count ||
      count === 65535 ||
      directorySize > maxDirectoryBytes ||
      offset + directorySize > tailOffset + end
    ) {
      throw new Error("The workbook archive is unsupported or damaged.");
    }
    const bytes = new Uint8Array(await file.slice(offset, offset + directorySize).arrayBuffer());
    const view = new DataView(bytes.buffer);
    let position = 0;
    for (let index = 0; index < count; index++) {
      if (position + 46 > directorySize || view.getUint32(position, true) !== 0x02014b50)
        throw new Error("Invalid file.");
      const nameSize = view.getUint16(position + 28, true);
      const nextPosition = position + 46 + nameSize +
        view.getUint16(position + 30, true) + view.getUint16(position + 32, true);
      if (nextPosition > directorySize) throw new Error("Invalid file.");
      const name = decoder.decode(
        bytes.subarray(position + 46, position + 46 + nameSize),
      );
      if (entries.has(name)) throw new Error("Invalid file.");
      entries.set(name, {
        method: view.getUint16(position + 10, true),
        compressedSize: view.getUint32(position + 20, true),
        size: view.getUint32(position + 24, true),
        offset: view.getUint32(position + 42, true),
      });
      position = nextPosition;
    }
    return entries;
  }
  throw new Error("Save the file as an unprotected .xlsx file and try again.");
}

async function readXml(file: Blob, entry: ZipEntry | undefined) {
  if (!entry || entry.size > maxXmlBytes || entry.compressedSize > maxXmlBytes)
    throw new Error("The first sheet is missing or too large.");
  const { offset, compressedSize, method, size } = entry;
  if (offset + 30 > file.size) throw new Error("Invalid file.");
  const header = new DataView(await file.slice(offset, offset + 30).arrayBuffer());
  if (
    header.getUint32(0, true) !== 0x04034b50 ||
    (header.getUint16(6, true) & 1) ||
    header.getUint16(8, true) !== method
  )
    throw new Error("Invalid file.");
  const start =
    offset +
    30 +
    header.getUint16(26, true) +
    header.getUint16(28, true);
  if (
    start + compressedSize > file.size ||
    (method !== 0 && method !== 8)
  )
    throw new Error("Invalid file.");
  const blob = file.slice(start, start + compressedSize);
  const stream =
    method === 8
      ? blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))
      : blob.stream();
  const reader = stream.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let expandedBytes = 0;
  let xml = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      expandedBytes += value.byteLength;
      if (expandedBytes > size)
        throw new Error("The first sheet is too large.");
      xml += decoder.decode(value, { stream: true });
    }
    if (expandedBytes !== size) throw new Error("Invalid file.");
    xml += decoder.decode();
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
  if (/<!DOCTYPE/i.test(xml)) throw new Error("Invalid file format.");
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.querySelector("parsererror"))
    throw new Error("Invalid file format.");
  return document;
}

function cellText(cell: Element, shared: string[]) {
  const value = cell.querySelector("v")?.textContent ?? "";
  switch (cell.getAttribute("t")) {
    case "s":
      return shared[Number(value)] ?? "";
    case "inlineStr":
      return [...cell.querySelectorAll("is > t, is > r > t")]
        .map((node) => node.textContent)
        .join("");
    default:
      return value;
  }
}

export async function readSerialNumbers(file: File) {
  const entries = await readDirectory(file);
  const workbook = await readXml(file, entries.get("xl/workbook.xml"));
  const relationships = await readXml(
    file,
    entries.get("xl/_rels/workbook.xml.rels"),
  );
  const sheet = workbook.querySelector("sheet");
  const id = sheet?.getAttribute("r:id");
  const target = [...relationships.getElementsByTagNameNS("*", "Relationship")]
    .find((entry) => entry.getAttribute("Id") === id)
    ?.getAttribute("Target");
  const path = target?.startsWith("/")
    ? target.slice(1)
    : target
      ? `xl/${target}`
      : "";
  const worksheet = await readXml(file, entries.get(path));
  const sharedEntry = entries.get("xl/sharedStrings.xml");
  const shared = sharedEntry
    ? [...(await readXml(file, sharedEntry)).querySelectorAll("si")].map(
        (node) =>
          [...node.querySelectorAll("si > t, si > r > t")]
            .map((text) => text.textContent)
            .join(""),
      )
    : [];

  const rows = [...worksheet.querySelectorAll("sheetData > row")];
  const headerIndex = rows.findIndex((row) =>
    [...row.querySelectorAll("c")].some((cell) =>
      /^serial[ _-]*number$/i.test(cellText(cell, shared).trim()),
    ),
  );
  const header = rows[headerIndex];
  const serialColumn = [...(header?.querySelectorAll("c") ?? [])]
    .find((cell) => /^serial[ _-]*number$/i.test(cellText(cell, shared).trim()))
    ?.getAttribute("r")
    ?.match(/^[A-Z]+/)?.[0];
  if (!serialColumn)
    throw new Error('Add a "Serial Number" column to the first sheet.');
  const serials = rows
    .slice(headerIndex + 1)
    .map((row) => {
      const cell = [...row.querySelectorAll("c")].find(
        (item) =>
          item.getAttribute("r")?.match(/^[A-Z]+/)?.[0] === serialColumn,
      );
      return cell ? cellText(cell, shared).trim() : "";
    })
    .filter(Boolean);
  if (!serials.length)
    throw new Error("Add at least one serial number below the column heading.");
  if (serials.some((serial) => !/^\d{8}$/.test(serial)))
    throw new Error(
      "Serial numbers must contain exactly eight digits. Format the column as text to preserve leading zeros.",
    );
  if (serials.length > 500)
    throw new Error("Use at most 500 serial numbers per file.");
  return [...new Set(serials)];
}

export interface ImportedLead {
  serialNumber: string;
  correspondentName: string;
  correspondentEmails: string[];
  correspondentPhone: string;
  correspondentAddress: string;
}

const leadHeaders = [
  "serial number",
  "correspondent name",
  "correspondent email",
  "correspondent phone",
  "correspondent address",
] as const;

function columnIndex(reference: string | null) {
  const letters = reference?.match(/^[A-Z]+/i)?.[0].toUpperCase();
  if (!letters) return -1;
  let index = 0;
  for (const letter of letters) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

export async function readLeadRows(file: File): Promise<ImportedLead[]> {
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose an .xlsx workbook smaller than 10 MB.");
  const entries = await readDirectory(file);
  const workbook = await readXml(file, entries.get("xl/workbook.xml"));
  const relationships = await readXml(file, entries.get("xl/_rels/workbook.xml.rels"));
  const sheetId = workbook.querySelector("sheet")?.getAttribute("r:id");
  const target = [...relationships.getElementsByTagNameNS("*", "Relationship")]
    .find((entry) => entry.getAttribute("Id") === sheetId)?.getAttribute("Target");
  const sheetPath = target?.startsWith("/") ? target.slice(1) : target ? `xl/${target}` : "";
  const worksheet = await readXml(file, entries.get(sheetPath));
  const sharedEntry = entries.get("xl/sharedStrings.xml");
  const shared = sharedEntry
    ? [...(await readXml(file, sharedEntry)).querySelectorAll("si")].map((node) =>
        [...node.querySelectorAll("si > t, si > r > t")].map((text) => text.textContent).join(""),
      )
    : [];
  const rows = [...worksheet.querySelectorAll("sheetData > row")];
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
  const headerIndex = rows.findIndex((row) => {
    const cells = [...row.querySelectorAll("c")];
    const values = new Set(cells.map((cell) => normalize(cellText(cell, shared))));
    return leadHeaders.every((header) => values.has(header));
  });
  if (headerIndex < 0) throw new Error(`The first sheet needs these columns: ${leadHeaders.map((header) => header.replace(/\b\w/g, (letter) => letter.toUpperCase())).join(", ")}.`);
  const headers = new Map<string, number>();
  for (const cell of rows[headerIndex].querySelectorAll("c")) {
    const label = normalize(cellText(cell, shared));
    if ((leadHeaders as readonly string[]).includes(label)) headers.set(label, columnIndex(cell.getAttribute("r")));
  }
  const leads: ImportedLead[] = [];
  for (const row of rows.slice(headerIndex + 1)) {
    const values = new Map<number, string>();
    for (const cell of row.querySelectorAll("c")) values.set(columnIndex(cell.getAttribute("r")), cellText(cell, shared).trim());
    const get = (key: string) => values.get(headers.get(key) ?? -1) ?? "";
    const serialNumber = get("serial number");
    const correspondentName = get("correspondent name");
    const correspondentEmails = [...new Set(get("correspondent email").split(/[\s,;]+/).map((email) => email.trim().toLowerCase()).filter(Boolean))];
    const correspondentPhone = get("correspondent phone");
    const correspondentAddress = get("correspondent address");
    if (![serialNumber, correspondentName, ...correspondentEmails, correspondentPhone, correspondentAddress].some(Boolean)) continue;
    leads.push({ serialNumber, correspondentName, correspondentEmails, correspondentPhone, correspondentAddress });
    if (leads.length > 500) throw new Error("Upload at most 500 leads per workbook.");
  }
  if (!leads.length) throw new Error("The workbook has no lead rows to upload.");
  return leads;
}
