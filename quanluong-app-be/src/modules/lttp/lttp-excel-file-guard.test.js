import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import test from "node:test";
import ExcelJS from "exceljs";
import { AppError } from "../../errors/app-error.js";
import {
  LTTP_EXCEL_MAX_BYTES,
  assertSafeLttpExcelUpload,
} from "./lttp-excel-file-guard.js";

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return ~c >>> 0;
}

function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const compressed = deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const localFull = Buffer.concat([local, name, compressed]);
    locals.push(localFull);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localFull.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralDir, end]);
}

async function validXlsxBuffer() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("BangGia");
  ws.addRow(["Mã", "Đơn giá"]);
  ws.addRow(["GAO", 1000]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function fileOf({ name, mime, buffer }) {
  return {
    originalname: name,
    mimetype: mime,
    buffer,
    size: buffer.length,
  };
}

test("accepts a real .xlsx workbook", async () => {
  const buffer = await validXlsxBuffer();
  await assertSafeLttpExcelUpload(
    fileOf({
      name: "bang-gia.xlsx",
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    }),
  );
});

test("rejects .xls with a save-as-xlsx message", async () => {
  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({ name: "bang-gia.xls", mime: "application/vnd.ms-excel", buffer: ole }),
      ),
    (err) =>
      err instanceof AppError &&
      err.statusCode === 400 &&
      /xlsx/i.test(err.message) &&
      /Excel/i.test(err.message),
  );
});

test("rejects OLE2 magic even when renamed to .xlsx", async () => {
  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({
          name: "bang-gia.xlsx",
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: ole,
        }),
      ),
    (err) => err instanceof AppError && err.statusCode === 400 && /xlsx/i.test(err.message),
  );
});

test("rejects HTML and CSV", async () => {
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({
          name: "bang-gia.xlsx",
          mime: "text/html",
          buffer: Buffer.from("<html><table></table></html>"),
        }),
      ),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({
          name: "bang-gia.csv",
          mime: "text/csv",
          buffer: Buffer.from("Ma,Don gia\nGAO,1"),
        }),
      ),
    (err) => err instanceof AppError && err.statusCode === 400,
  );
});

test("blocks .xlsm renamed to .xlsx when ZIP contains vbaProject.bin", async () => {
  const zip = buildZip([
    { name: "[Content_Types].xml", data: "<Types></Types>" },
    { name: "xl/workbook.xml", data: "<workbook/>" },
    { name: "xl/vbaProject.bin", data: "macro" },
  ]);
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({
          name: "macro.xlsx",
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: zip,
        }),
      ),
    (err) => err instanceof AppError && err.statusCode === 400 && /macro|xlsm|vba/i.test(err.message),
  );
});

test("rejects zip bombs by uncompressed size or compression ratio", async () => {
  const bomb = buildZip([
    { name: "xl/workbook.xml", data: Buffer.alloc(2 * 1024 * 1024, 0x61) },
  ]);
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({
          name: "bomb.xlsx",
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer: bomb,
        }),
      ),
    (err) => err instanceof AppError && err.statusCode === 400 && /nén|zip|dung lượng/i.test(err.message),
  );
});

test("rejects oversized buffers before parse", async () => {
  const buffer = Buffer.alloc(LTTP_EXCEL_MAX_BYTES + 1, 0x50);
  buffer[0] = 0x50;
  buffer[1] = 0x4b;
  await assert.rejects(
    () =>
      assertSafeLttpExcelUpload(
        fileOf({
          name: "big.xlsx",
          mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer,
        }),
      ),
    (err) => err instanceof AppError && (err.statusCode === 400 || err.statusCode === 413),
  );
});
