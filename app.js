/* ==========================================================================
   HOMOLOGADOR CUPS A SOAT 2026 — MOTOR DINÁMICO EXACTO (SIN REDONDEOS)
   Archivo JavaScript separado — Compatible con Flowbite + ApexCharts + data.js
   ========================================================================== */

if (window.tailwind) {
  window.tailwind.config = {
    darkMode: "class"
  };
}

(() => {
  "use strict";

  const DATA = window.SOAT_DATA;
  if (!DATA) {
    console.error("No se cargó data.js correctamente.");
    return;
  }
  const DATA_YEAR = 2026;
  const CALENDAR_YEAR = new Date().getFullYear();

  // ------------------------------------------------------------------------
  // 1. ARITMÉTICA EXACTA SIN REDONDEOS (CERO ERROR DE PUNTO FLOTANTE)
  // ------------------------------------------------------------------------
  const exactCop = (uvb, uvbValue) => {
    const uvbCents = Math.round(Number(uvb) * 100);
    const valCents = Math.round(Number(uvbValue) * 100);
    // (uvbCents / 100) * (valCents / 100) = (uvbCents * valCents) / 10000
    const raw = (uvbCents * valCents) / 10000;
    return Number(raw.toFixed(2));
  };

  const fmtCOP = (num) => {
    if (num === null || num === undefined || Number.isNaN(num)) return "Al consumo";
    return "$" + Number(num).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  const fmtUVB = (num) => {
    if (num === null || num === undefined || Number.isNaN(num)) return "Al consumo";
    return Number(num).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  const fmtInt = (num) => Number(num).toLocaleString("en-US");

  const escHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  // ------------------------------------------------------------------------
  // 2. INDEXACIÓN EN MEMORIA PARA BÚSQUEDAS SUB-MILISEGUNDO
  // ------------------------------------------------------------------------
  const RECORDS = DATA.homologador.map((r, idx) => ({
    id: idx,
    cups: r[0],
    descCups: r[1],
    soat: r[2],
    descSoat: r[3],
    tipo: r[4] === 1 ? "GRUPO_QUIRURGICO" : "TARIFA_FIJA_UVB",
    grupo: r[5],
    uvb: r[6],
    rips: r[7],
    cobertura: r[8],
    relacion: r[9] === 1 ? "1:N" : "1:1",
    searchBlob: (r[0] + " " + r[1] + " " + r[2] + " " + r[3] + " " + r[5]).toLowerCase()
  }));

  const CUPS_MAP = new Map();
  const QX_COUNT_MAP = new Map();

  for (const rec of RECORDS) {
    if (!CUPS_MAP.has(rec.cups)) CUPS_MAP.set(rec.cups, []);
    CUPS_MAP.get(rec.cups).push(rec);
    if (rec.grupo) {
      QX_COUNT_MAP.set(rec.grupo, (QX_COUNT_MAP.get(rec.grupo) || 0) + 1);
    }
  }

  const QX_MAP = new Map(DATA.gruposQx.map((g) => [g.grupo, g]));

  const TARIFARIO = DATA.tarifario.map((t, idx) => ({
    id: idx,
    cod: t[0],
    sec: t[1],
    desc: t[2],
    uvb: t[3],
    searchBlob: (t[0] + " " + t[1] + " " + t[2]).toLowerCase()
  }));

  const ARTICULOS_SOAT = DATA.articulosSoat || {};
  const MANUAL_SOAT = (DATA.manualSoat || []).map((m, idx) => {
    const cod = String(m[0]);
    const padded5 = /^\d{4}$/.test(cod) ? "0" + cod : "";
    const alias =
      cod === "19547" ? "119547" : cod === "24.2" ? "24,2 21402 21403" : "";
    const artInfo = ARTICULOS_SOAT[String(m[2])] || [m[1], `Art. ${m[2]}`];
    const artLabel = artInfo[1];
    return {
      id: idx,
      cod,
      cap: m[1],
      art: m[2],
      artLabel,
      sec: m[3],
      desc: m[4],
      tipo: m[5] === 1 ? "GRUPO_QUIRURGICO" : "TARIFA_FIJA_UVB",
      grupo: m[6] || "",
      smldv: m[7],
      uvb: m[8],
      origen: m[9] === 1 ? "ANEXADO" : "CARGADO",
      searchBlob: `${cod} ${padded5} ${alias} ${artLabel} ${m[3]} ${m[4]} ${m[6] || ""}`.toLowerCase()
    };
  });

  // ------------------------------------------------------------------------
  // 3. ESTADO GLOBAL DE LA APLICACIÓN
  // ------------------------------------------------------------------------
  const state = {
    uvbValue: DATA.meta.uvbBase || 12110,
    activeView: "tablero",
    darkMode: false,

    // Dashboard Filters
    dashTipo: "TODOS",
    dashCob: "TODOS",
    dashRips: "TODOS",
    dashRel: "TODOS",
    dashFiltered: RECORDS,

    // Homologador Explorer
    homSearch: "",
    homTipo: "TODOS",
    homGrupo: "TODOS",
    homRips: "TODOS",
    homCob: "TODOS",
    homRel: "TODOS",
    homSortCol: "cups",
    homSortAsc: true,
    homPage: 1,
    homPageSize: 50,
    homFiltered: RECORDS,

    // Surgical Simulator
    selectedQx: "08",

    // Tarifario Explorer
    tarSearch: "",
    tarSec: "TODAS",
    tarPage: 1,
    tarPageSize: 50,
    tarFiltered: TARIFARIO,

    // Manual SOAT Puro (Decreto 2423 de 1996)
    msoatSearch: "",
    msoatCap: "TODOS",
    msoatArt: "TODOS",
    msoatGrupo: "TODOS",
    msoatOrigen: "TODOS",
    msoatSortCol: "cod",
    msoatSortAsc: true,
    msoatPage: 1,
    msoatPageSize: 50,
    msoatFiltered: MANUAL_SOAT,

    // Liquidador Rápido (Cart)
    cart: [],

    // Charts
    charts: {
      qxCounts: null,
      cardinality: null,
      qxStack: null
    }
  };

  // ------------------------------------------------------------------------
  // 4. NOTIFICACIONES TOAST & CLIPBOARD & CSV EXPORT
  // ------------------------------------------------------------------------
  let toastTimer = null;
  const showToast = (msg) => {
    const toast = document.getElementById("app-toast");
    const msgEl = document.getElementById("app-toast-msg");
    if (!toast || !msgEl) return;
    msgEl.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.add("hidden"), 2600);
  };

  const copyText = (text, label) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => showToast(`${label}: ${text} copiado`));
    } else {
      showToast(`${label}: ${text}`);
    }
  };

  const downloadCSV = (filename, headers, rows) => {
    const escapeCell = (v) => {
      const s = String(v ?? "");
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.map(escapeCell).join(",")];
    for (const row of rows) {
      lines.push(row.map(escapeCell).join(","));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Descargado: ${filename}`);
  };

  // ------------------------------------------------------------------------
  // 4B. MOTOR DE EXPORTACIÓN EXCEL (.XLSX) CON DISEÑO EJECUTIVO INSTITUCIONAL
  // ------------------------------------------------------------------------
  const colLetter = (colIdx) => {
    let n = colIdx;
    let s = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };

  const XLS_BORDER_DATA = {
    top: { style: "thin", color: { argb: "FFE2E8F0" } },
    left: { style: "thin", color: { argb: "FFE2E8F0" } },
    bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
    right: { style: "thin", color: { argb: "FFE2E8F0" } }
  };

  const XLS_BORDER_HEADER = {
    top: { style: "thin", color: { argb: "FF0F2C59" } },
    left: { style: "thin", color: { argb: "FF26508E" } },
    bottom: { style: "medium", color: { argb: "FFD4A017" } },
    right: { style: "thin", color: { argb: "FF26508E" } }
  };

  const XLS_BORDER_TOTAL = {
    top: { style: "medium", color: { argb: "FFD4A017" } },
    left: { style: "thin", color: { argb: "FF1E3A8A" } },
    bottom: { style: "double", color: { argb: "FF0F2C59" } },
    right: { style: "thin", color: { argb: "FF1E3A8A" } }
  };

  const mkDataStyle = (bgArgb, fontOpts, alignH = "left", numFmt = undefined) => {
    const st = {
      font: { name: "Calibri", size: 10, color: { argb: "FF1E293B" }, ...fontOpts },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: bgArgb } },
      alignment: { vertical: "middle", horizontal: alignH, wrapText: false },
      border: XLS_BORDER_DATA
    };
    if (numFmt) st.numFmt = numFmt;
    return st;
  };

  const XLS_PALETTE = {
    odd: {
      code: mkDataStyle("FFFFFFFF", { name: "Consolas", bold: true, color: { argb: "FF0F2C59" } }, "left", "@"),
      codeCenter: mkDataStyle("FFFFFFFF", { name: "Consolas", bold: true, color: { argb: "FF0F2C59" } }, "center", "@"),
      text: mkDataStyle("FFFFFFFF", {}, "left"),
      textBold: mkDataStyle("FFFFFFFF", { bold: true, color: { argb: "FF0F172A" } }, "left"),
      muted: mkDataStyle("FFFFFFFF", { color: { argb: "FF475569" } }, "left"),
      center: mkDataStyle("FFFFFFFF", { bold: true, color: { argb: "FF334155" } }, "center"),
      int: mkDataStyle("FFFFFFFF", { bold: true, color: { argb: "FF0F2C59" } }, "center", "#,##0"),
      uvb: mkDataStyle("FFFFFFFF", { bold: true, color: { argb: "FF334155" } }, "right", "#,##0.00"),
      cop: mkDataStyle("FFFFFDF6", { bold: true, color: { argb: "FF0F2C59" } }, "right", "$#,##0.00"),
      copMuted: mkDataStyle("FFFFFFFF", { color: { argb: "FF334155" } }, "right", "$#,##0.00")
    },
    even: {
      code: mkDataStyle("FFF8FAFC", { name: "Consolas", bold: true, color: { argb: "FF0F2C59" } }, "left", "@"),
      codeCenter: mkDataStyle("FFF8FAFC", { name: "Consolas", bold: true, color: { argb: "FF0F2C59" } }, "center", "@"),
      text: mkDataStyle("FFF8FAFC", {}, "left"),
      textBold: mkDataStyle("FFF8FAFC", { bold: true, color: { argb: "FF0F172A" } }, "left"),
      muted: mkDataStyle("FFF8FAFC", { color: { argb: "FF475569" } }, "left"),
      center: mkDataStyle("FFF8FAFC", { bold: true, color: { argb: "FF334155" } }, "center"),
      int: mkDataStyle("FFF8FAFC", { bold: true, color: { argb: "FF0F2C59" } }, "center", "#,##0"),
      uvb: mkDataStyle("FFF8FAFC", { bold: true, color: { argb: "FF334155" } }, "right", "#,##0.00"),
      cop: mkDataStyle("FFFFF9EB", { bold: true, color: { argb: "FF0F2C59" } }, "right", "$#,##0.00"),
      copMuted: mkDataStyle("FFF8FAFC", { color: { argb: "FF334155" } }, "right", "$#,##0.00")
    },
    badges: {
      qx: mkDataStyle("FFFFF1F2", { bold: true, size: 9.5, color: { argb: "FF9E2A2B" } }, "center", "@"),
      uvb: mkDataStyle("FFFFFBEB", { bold: true, size: 9.5, color: { argb: "FF92400E" } }, "center"),
      green: mkDataStyle("FFECFDF5", { bold: true, size: 9.5, color: { argb: "FF065F46" } }, "center", "@"),
      blue: mkDataStyle("FFEFF6FF", { bold: true, size: 9.5, color: { argb: "FF1E40AF" } }, "center", "@"),
      slate: mkDataStyle("FFF1F5F9", { bold: true, size: 9.5, color: { argb: "FF475569" } }, "center", "@")
    },
    total: {
      label: {
        font: { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
        alignment: { vertical: "middle", horizontal: "left" },
        border: XLS_BORDER_TOTAL
      },
      center: {
        font: { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFDE68A" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
        alignment: { vertical: "middle", horizontal: "center" },
        border: XLS_BORDER_TOTAL,
        numFmt: "#,##0"
      },
      uvb: {
        font: { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
        alignment: { vertical: "middle", horizontal: "right" },
        border: XLS_BORDER_TOTAL,
        numFmt: "#,##0.00"
      },
      cop: {
        font: { name: "Calibri", size: 11, bold: true, color: { argb: "FFFCD34D" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
        alignment: { vertical: "middle", horizontal: "right" },
        border: XLS_BORDER_TOTAL,
        numFmt: "$#,##0.00"
      }
    }
  };

  const nowStamp = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const setupExecutiveSheet = (ws, { title, subtitle, kpiText, columns }) => {
    const colCount = columns.length;
    const lastCol = colLetter(colCount);

    ws.columns = columns.map((c) => ({ key: c.key, width: c.width }));
    ws.pageSetup = {
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9
    };

    // Row 1: Institutional Navy Banner
    const r1 = ws.getRow(1);
    r1.height = 31;
    r1.getCell(1).value = title;
    ws.mergeCells(`A1:${lastCol}1`);
    r1.getCell(1).style = {
      font: { name: "Calibri", size: 13.5, bold: true, color: { argb: "FFFFFFFF" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
      alignment: { vertical: "middle", horizontal: "left", indent: 1 },
      border: { bottom: { style: "medium", color: { argb: "FFD4A017" } } }
    };

    // Row 2: Gold Metadata Strip
    const r2 = ws.getRow(2);
    r2.height = 20;
    r2.getCell(1).value = subtitle;
    ws.mergeCells(`A2:${lastCol}2`);
    r2.getCell(1).style = {
      font: { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF0F2C59" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFBEB" } },
      alignment: { vertical: "middle", horizontal: "left", indent: 1 },
      border: { bottom: { style: "thin", color: { argb: "FFE2C066" } } }
    };

    // Row 3: KPI Summary Strip
    const r3 = ws.getRow(3);
    r3.height = 19;
    r3.getCell(1).value = kpiText;
    ws.mergeCells(`A3:${lastCol}3`);
    r3.getCell(1).style = {
      font: { name: "Calibri", size: 9.5, bold: true, color: { argb: "FF334155" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } },
      alignment: { vertical: "middle", horizontal: "left", indent: 1 },
      border: { bottom: { style: "thin", color: { argb: "FFCBD5E1" } } }
    };

    // Row 4: Clean Spacer
    ws.getRow(4).height = 6;

    // Row 5: Table Column Headers
    const r5 = ws.getRow(5);
    r5.height = 26;
    columns.forEach((col, i) => {
      const cell = r5.getCell(i + 1);
      cell.value = col.header;
      cell.style = {
        font: { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF163A70" } },
        alignment: { vertical: "middle", horizontal: col.headerAlign || "center", wrapText: true },
        border: XLS_BORDER_HEADER
      };
    });

    ws.views = [{ state: "frozen", ySplit: 5, showGridLines: true }];
    ws.autoFilter = {
      from: { row: 5, column: 1 },
      to: { row: 5, column: colCount }
    };

    return 6;
  };

  const appendSummaryAndQxSheet = (wb, summaryTitle, metrics) => {
    const ws = wb.addWorksheet("Resumen y Grupos Qx", {
      properties: { tabColor: { argb: "FFD4A017" } }
    });

    const cols = [
      { header: "GRUPO QX", key: "g", width: 13, headerAlign: "center" },
      { header: "CLASIFICACIÓN", key: "tipo", width: 16, headerAlign: "center" },
      { header: "CIRUJANO (COP)", key: "cir", width: 19, headerAlign: "right" },
      { header: "ANESTESIÓLOGO (COP)", key: "ane", width: 21, headerAlign: "right" },
      { header: "AYUDANTÍA (COP)", key: "ayu", width: 19, headerAlign: "right" },
      { header: "DERECHOS SALA (COP)", key: "sal", width: 21, headerAlign: "right" },
      { header: "MATERIALES (COP)", key: "mat", width: 20, headerAlign: "right" },
      { header: "TOTAL UVB", key: "uvb", width: 15, headerAlign: "right" },
      { header: "TOTAL EXACTO (COP)", key: "cop", width: 22, headerAlign: "right" }
    ];

    ws.columns = cols.map((c) => ({ key: c.key, width: c.width }));
    ws.views = [{ showGridLines: true }];

    const r1 = ws.getRow(1);
    r1.height = 30;
    r1.getCell(1).value = summaryTitle;
    ws.mergeCells("A1:I1");
    r1.getCell(1).style = {
      font: { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
      alignment: { vertical: "middle", horizontal: "left", indent: 1 },
      border: { bottom: { style: "medium", color: { argb: "FFD4A017" } } }
    };

    let rowIdx = 3;
    const secHead = ws.getRow(rowIdx++);
    secHead.height = 22;
    secHead.getCell(1).value = "PARÁMETROS DE LIQUIDACIÓN Y RESUMEN EJECUTIVO";
    ws.mergeCells(`A${rowIdx - 1}:D${rowIdx - 1}`);
    secHead.getCell(1).style = {
      font: { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF2B6777" } },
      alignment: { vertical: "middle", horizontal: "left", indent: 1 }
    };

    metrics.forEach(([k, v, fmt], i) => {
      const rr = ws.getRow(rowIdx++);
      rr.height = 19;
      const bg = i % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
      ws.mergeCells(`A${rowIdx - 1}:B${rowIdx - 1}`);
      ws.mergeCells(`C${rowIdx - 1}:D${rowIdx - 1}`);
      rr.getCell(1).value = k;
      rr.getCell(1).style = mkDataStyle(bg, { bold: true, color: { argb: "FF334155" } }, "left");
      rr.getCell(2).style = rr.getCell(1).style;
      rr.getCell(3).value = v;
      rr.getCell(3).style = mkDataStyle(
        bg,
        { bold: true, color: { argb: "FF0F2C59" } },
        typeof v === "number" ? "right" : "left",
        fmt
      );
      rr.getCell(4).style = rr.getCell(3).style;
    });

    rowIdx += 1;
    const qxTitleRow = ws.getRow(rowIdx++);
    qxTitleRow.height = 24;
    qxTitleRow.getCell(1).value = `MATRIZ DE REFERENCIA — 16 GRUPOS QUIRÚRGICOS OFICIALES (UVB = ${fmtCOP(state.uvbValue)})`;
    ws.mergeCells(`A${rowIdx - 1}:I${rowIdx - 1}`);
    qxTitleRow.getCell(1).style = {
      font: { name: "Calibri", size: 10.5, bold: true, color: { argb: "FFFFFFFF" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2C59" } },
      alignment: { vertical: "middle", horizontal: "left", indent: 1 },
      border: { bottom: { style: "medium", color: { argb: "FFD4A017" } } }
    };

    const qxHdr = ws.getRow(rowIdx++);
    qxHdr.height = 24;
    cols.forEach((c, idx) => {
      const cell = qxHdr.getCell(idx + 1);
      cell.value = c.header;
      cell.style = {
        font: { name: "Calibri", size: 9.5, bold: true, color: { argb: "FFFFFFFF" } },
        fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF163A70" } },
        alignment: { vertical: "middle", horizontal: c.headerAlign },
        border: XLS_BORDER_HEADER
      };
    });

    DATA.gruposQx.forEach((g, idx) => {
      const rr = ws.getRow(rowIdx++);
      rr.height = 19.5;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      const isSpec = g.tipo === "ESPECIAL";

      rr.getCell(1).value = g.grupo;
      rr.getCell(1).style = p.codeCenter;

      rr.getCell(2).value = g.tipo;
      rr.getCell(2).style = isSpec ? XLS_PALETTE.badges.qx : XLS_PALETTE.badges.blue;

      rr.getCell(3).value = exactCop(g.cir.uvb, state.uvbValue);
      rr.getCell(3).style = p.copMuted;

      rr.getCell(4).value = exactCop(g.ane.uvb, state.uvbValue);
      rr.getCell(4).style = p.copMuted;

      rr.getCell(5).value = g.ayu.uvb > 0 ? exactCop(g.ayu.uvb, state.uvbValue) : "No aplica";
      rr.getCell(5).style = g.ayu.uvb > 0 ? p.copMuted : p.center;

      rr.getCell(6).value = exactCop(g.sal.uvb, state.uvbValue);
      rr.getCell(6).style = p.copMuted;

      rr.getCell(7).value = g.mat.uvb !== null ? exactCop(g.mat.uvb, state.uvbValue) : "Al consumo";
      rr.getCell(7).style = g.mat.uvb !== null ? p.copMuted : XLS_PALETTE.badges.uvb;

      rr.getCell(8).value = g.totalUvb;
      rr.getCell(8).style = p.uvb;

      rr.getCell(9).value = exactCop(g.totalUvb, state.uvbValue);
      rr.getCell(9).style = p.cop;
    });
  };

  const saveExcelWorkbook = async (wb, filename) => {
    wb.creator = "Sistema Homologador y Manual SOAT";
    wb.created = new Date();
    const outName = filename.replace(/\.csv$/i, ".xlsx");
    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = outName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Excel descargado: ${outName}`);
  };

  // ------------------------------------------------------------------------
  // 5. NAVEGACIÓN POR PESTAÑAS (FLOWBITE BOTTOM NAVIGATION)
  // ------------------------------------------------------------------------
  const switchView = (viewName) => {
    state.activeView = viewName;
    document.querySelectorAll(".view-panel").forEach((sec) => {
      sec.classList.toggle("active-view", sec.id === `view-${viewName}`);
    });
    document.querySelectorAll(".dock-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.view === viewName);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (viewName === "tablero") {
      setTimeout(() => {
        Object.values(state.charts).forEach((ch) => ch && ch.resize());
      }, 80);
    }
  };

  // ------------------------------------------------------------------------
  // 6. TEMA CLARO / OSCURO
  // ------------------------------------------------------------------------
  const applyTheme = (isDark) => {
    state.darkMode = isDark;
    document.documentElement.classList.toggle("dark", isDark);
    document.getElementById("icon-sun").classList.toggle("hidden", !isDark);
    document.getElementById("icon-moon").classList.toggle("hidden", isDark);
    renderCharts();
  };

  // ------------------------------------------------------------------------
  // 7. TABLERO EJECUTIVO: KPIs + FILTROS + CONSULTA RÁPIDA + APEXCHARTS
  // ------------------------------------------------------------------------
  const updateDashboardFilters = () => {
    state.dashFiltered = RECORDS.filter((r) => {
      if (state.dashTipo !== "TODOS" && r.tipo !== state.dashTipo) return false;
      if (state.dashCob !== "TODOS" && r.cobertura !== state.dashCob) return false;
      if (state.dashRips !== "TODOS" && r.rips !== state.dashRips) return false;
      if (state.dashRel !== "TODOS" && r.relacion !== state.dashRel) return false;
      return true;
    });

    const n = state.dashFiltered.length;
    let sumCop = 0;
    let minCop = Infinity;
    let maxCop = -Infinity;

    for (const r of state.dashFiltered) {
      const c = exactCop(r.uvb, state.uvbValue);
      sumCop += c;
      if (c < minCop) minCop = c;
      if (c > maxCop) maxCop = c;
    }

    const avgCop = n > 0 ? sumCop / n : 0;
    document.getElementById("kpi-filtro-count").textContent = fmtInt(n);
    document.getElementById("kpi-filtro-avg").textContent = `Prom: ${fmtCOP(avgCop)}`;
    document.getElementById("dash-filter-range").textContent =
      n > 0 ? `${fmtCOP(minCop)} — ${fmtCOP(maxCop)}` : "Sin coincidencias";
  };

  const renderStaticKpis = () => {
    const total = RECORDS.length;
    const fija = RECORDS.filter((r) => r.tipo === "TARIFA_FIJA_UVB").length;
    const qx = total - fija;
    const uno = RECORDS.filter((r) => r.relacion === "1:1").length;
    const mult = total - uno;

    document.getElementById("kpi-total").textContent = fmtInt(total);
    document.getElementById("kpi-unique-badge").textContent = `${fmtInt(DATA.meta.uniqueCups)} CUPS únicos`;
    document.getElementById("kpi-fija").textContent = fmtInt(fija);
    document.getElementById("kpi-fija-pct").textContent = `${((fija / total) * 100).toFixed(1)}% Circular 047`;
    document.getElementById("kpi-qx").textContent = fmtInt(qx);
    document.getElementById("kpi-qx-pct").textContent = `${((qx / total) * 100).toFixed(1)}% Grupos 02–23`;
    document.getElementById("kpi-uno").textContent = fmtInt(uno);
    document.getElementById("kpi-uno-pct").textContent = `${((uno / total) * 100).toFixed(1)}% · 1:N: ${fmtInt(mult)}`;
  };

  let activeQuickRecord = null;
  const renderQuickCups = (rawQuery, selectIdx = 0) => {
    const q = String(rawQuery || "").trim().toUpperCase();
    const padded = /^\d{1,6}$/.test(q) ? q.padStart(6, "0") : q;

    let matches = CUPS_MAP.get(padded) || CUPS_MAP.get(q);
    if (!matches && q.length >= 2) {
      matches = RECORDS.filter((r) => r.cups.startsWith(q) || r.soat === q).slice(0, 8);
    }

    const badge = document.getElementById("quick-cups-matches");
    const extraEl = document.getElementById("qc-extra-links");

    if (!matches || matches.length === 0) {
      activeQuickRecord = null;
      badge.textContent = "0 registros";
      document.getElementById("qc-cups").textContent = q || "—";
      document.getElementById("qc-tipo").textContent = "SIN COINCIDENCIA";
      document.getElementById("qc-meta").textContent = "—";
      document.getElementById("qc-desc-cups").textContent = "No encontrado en el plano válido Circular 047";
      document.getElementById("qc-soat").textContent = "—";
      document.getElementById("qc-desc-soat").textContent = "Verifica el código CUPS o usa Ctrl+K";
      document.getElementById("qc-uvb").textContent = "0.00 UVB";
      document.getElementById("qc-cop").textContent = "$0.00";
      extraEl.classList.add("hidden");
      return;
    }

    const rec = matches[selectIdx] || matches[0];
    activeQuickRecord = rec;
    badge.textContent = `${matches.length} registro${matches.length > 1 ? "s" : ""}`;

    document.getElementById("qc-cups").textContent = rec.cups;
    document.getElementById("qc-tipo").textContent =
      rec.tipo === "GRUPO_QUIRURGICO" ? `GRUPO QX ${rec.grupo}` : "TARIFA FIJA UVB";
    document.getElementById("qc-meta").textContent =
      `${rec.rips || "N/A"} · ${rec.cobertura || "N/A"} · ${rec.relacion}`;
    document.getElementById("qc-desc-cups").textContent = rec.descCups;
    document.getElementById("qc-soat").textContent = rec.soat;
    document.getElementById("qc-desc-soat").textContent = rec.descSoat;
    document.getElementById("qc-uvb").textContent = `${fmtUVB(rec.uvb)} UVB`;
    document.getElementById("qc-cop").textContent = fmtCOP(exactCop(rec.uvb, state.uvbValue));

    if (matches.length > 1) {
      extraEl.classList.remove("hidden");
      extraEl.innerHTML = matches
        .map(
          (m, idx) => `
          <button type="button" data-qc-idx="${idx}" class="qc-alt-btn px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
            idx === selectIdx
              ? "bg-[#0F2C59] text-white border-[#0F2C59] dark:bg-amber-400 dark:text-slate-950"
              : "bg-white text-slate-700 border-slate-300 hover:border-amber-400 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600"
          }">
            SOAT ${escHtml(m.soat)} ${m.grupo ? `(Qx ${m.grupo})` : ""} · ${fmtCOP(exactCop(m.uvb, state.uvbValue))}
          </button>`
        )
        .join("");

      extraEl.querySelectorAll(".qc-alt-btn").forEach((btn) => {
        btn.addEventListener("click", () => renderQuickCups(rawQuery, Number(btn.dataset.qcIdx)));
      });
    } else {
      extraEl.classList.add("hidden");
      extraEl.innerHTML = "";
    }
  };

  // ApexCharts (Zero subtitles!)
  const renderCharts = () => {
    if (typeof ApexCharts === "undefined") return;

    const isDark = state.darkMode;
    const textColor = isDark ? "#cbd5e1" : "#334155";
    const gridColor = isDark ? "rgba(148,163,184,0.12)" : "rgba(15,44,89,0.08)";
    const groups = DATA.gruposQx;
    const qxCats = groups.map((g) => `G${g.grupo}`);
    const qxCounts = groups.map((g) => QX_COUNT_MAP.get(g.grupo) || 0);

    // 1. Bar Chart: Procedimientos por Grupo Qx
    const optCounts = {
      chart: {
        type: "bar",
        height: 300,
        toolbar: { show: false },
        fontFamily: "Plus Jakarta Sans, sans-serif",
        background: "transparent",
        events: {
          dataPointSelection: (_e, _ctx, cfg) => {
            const grp = groups[cfg.dataPointIndex]?.grupo;
            if (grp) {
              state.selectedQx = grp;
              renderSurgicalSimulator();
              switchView("quirurgico");
            }
          }
        }
      },
      theme: { mode: isDark ? "dark" : "light" },
      series: [{ name: "CUPS Homologados", data: qxCounts }],
      colors: [isDark ? "#d4a017" : "#0f2c59"],
      plotOptions: {
        bar: { borderRadius: 6, columnWidth: "62%", distributed: false }
      },
      dataLabels: { enabled: false },
      xaxis: {
        categories: qxCats,
        labels: { style: { colors: textColor, fontWeight: 700, fontSize: "11px" } }
      },
      yaxis: {
        labels: { style: { colors: textColor, fontSize: "11px" } }
      },
      grid: { borderColor: gridColor, strokeDashArray: 4 },
      tooltip: {
        y: { formatter: (val) => `${fmtInt(val)} procedimientos` }
      }
    };

    if (state.charts.qxCounts) state.charts.qxCounts.destroy();
    state.charts.qxCounts = new ApexCharts(document.querySelector("#chart-qx-counts"), optCounts);
    state.charts.qxCounts.render();

    // 2. Grouped Horizontal Bar: Cardinalidad 1:1 vs 1:N por Tipo
    const fija11 = RECORDS.filter((r) => r.tipo === "TARIFA_FIJA_UVB" && r.relacion === "1:1").length;
    const fija1N = RECORDS.filter((r) => r.tipo === "TARIFA_FIJA_UVB" && r.relacion === "1:N").length;
    const qx11 = RECORDS.filter((r) => r.tipo === "GRUPO_QUIRURGICO" && r.relacion === "1:1").length;
    const qx1N = RECORDS.filter((r) => r.tipo === "GRUPO_QUIRURGICO" && r.relacion === "1:N").length;

    const optCard = {
      chart: {
        type: "bar",
        height: 300,
        toolbar: { show: false },
        fontFamily: "Plus Jakarta Sans, sans-serif",
        background: "transparent"
      },
      theme: { mode: isDark ? "dark" : "light" },
      series: [
        { name: "Directa (1:1)", data: [fija11, qx11] },
        { name: "Múltiple (1:N)", data: [fija1N, qx1N] }
      ],
      colors: ["#0f2c59", "#d4a017"],
      plotOptions: {
        bar: { horizontal: true, borderRadius: 6, barHeight: "55%" }
      },
      dataLabels: {
        enabled: true,
        style: { fontSize: "11px", fontWeight: 700 },
        formatter: (val) => fmtInt(val)
      },
      xaxis: {
        categories: ["Tarifa Fija UVB", "Grupo Quirúrgico"],
        labels: { style: { colors: textColor, fontSize: "11px" } }
      },
      yaxis: {
        labels: { style: { colors: textColor, fontWeight: 700, fontSize: "11px" } }
      },
      grid: { borderColor: gridColor, strokeDashArray: 4 },
      legend: { position: "bottom", labels: { colors: textColor } }
    };

    if (state.charts.cardinality) state.charts.cardinality.destroy();
    state.charts.cardinality = new ApexCharts(document.querySelector("#chart-cardinality"), optCard);
    state.charts.cardinality.render();

    // 3. Stacked Column Chart: Exact COP by Surgical Component
    const optStack = {
      chart: {
        type: "bar",
        height: 330,
        stacked: true,
        toolbar: { show: false },
        fontFamily: "Plus Jakarta Sans, sans-serif",
        background: "transparent"
      },
      theme: { mode: isDark ? "dark" : "light" },
      series: [
        { name: "Cirujano", data: groups.map((g) => exactCop(g.cir.uvb, state.uvbValue)) },
        { name: "Anestesiólogo", data: groups.map((g) => exactCop(g.ane.uvb, state.uvbValue)) },
        { name: "Ayudantía Qx", data: groups.map((g) => exactCop(g.ayu.uvb, state.uvbValue)) },
        { name: "Derechos de Sala", data: groups.map((g) => exactCop(g.sal.uvb, state.uvbValue)) },
        { name: "Materiales", data: groups.map((g) => (g.mat.uvb !== null ? exactCop(g.mat.uvb, state.uvbValue) : 0)) }
      ],
      colors: ["#0f2c59", "#2b6777", "#d4a017", "#3b82f6", "#9e2a2b"],
      plotOptions: {
        bar: { borderRadius: 4, columnWidth: "58%" }
      },
      dataLabels: { enabled: false },
      xaxis: {
        categories: qxCats,
        labels: { style: { colors: textColor, fontWeight: 700, fontSize: "11px" } }
      },
      yaxis: {
        labels: {
          style: { colors: textColor, fontSize: "11px" },
          formatter: (val) => "$" + (val / 1000000).toFixed(1) + "M"
        }
      },
      grid: { borderColor: gridColor, strokeDashArray: 4 },
      legend: { position: "bottom", labels: { colors: textColor } },
      tooltip: {
        y: { formatter: (val) => fmtCOP(val) }
      }
    };

    if (state.charts.qxStack) state.charts.qxStack.destroy();
    state.charts.qxStack = new ApexCharts(document.querySelector("#chart-qx-stack"), optStack);
    state.charts.qxStack.render();
  };

  // ------------------------------------------------------------------------
  // 8. VISTA 2: PLANO HOMOLOGADOR (FILTRADO, ORDENAMIENTO Y PAGINACIÓN)
  // ------------------------------------------------------------------------
  const filterHomologador = () => {
    const q = state.homSearch.trim().toLowerCase();
    const terms = q ? q.split(/\s+/) : [];

    state.homFiltered = RECORDS.filter((r) => {
      if (state.homTipo !== "TODOS" && r.tipo !== state.homTipo) return false;
      if (state.homGrupo !== "TODOS" && r.grupo !== state.homGrupo) return false;
      if (state.homRips !== "TODOS" && r.rips !== state.homRips) return false;
      if (state.homCob !== "TODOS" && r.cobertura !== state.homCob) return false;
      if (state.homRel !== "TODOS" && r.relacion !== state.homRel) return false;
      for (const t of terms) {
        if (!r.searchBlob.includes(t)) return false;
      }
      return true;
    });

    sortHomologador();
    state.homPage = 1;
    renderHomologadorTable();
  };

  const sortHomologador = () => {
    const col = state.homSortCol;
    const dir = state.homSortAsc ? 1 : -1;
    state.homFiltered.sort((a, b) => {
      if (col === "uvb" || col === "cop") return (a.uvb - b.uvb) * dir;
      if (col === "soat") return (Number(a.soat) - Number(b.soat) || a.soat.localeCompare(b.soat)) * dir;
      return String(a[col] || "").localeCompare(String(b[col] || "")) * dir;
    });
  };

  const renderHomologadorTable = () => {
    const total = state.homFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.homPageSize));
    if (state.homPage > totalPages) state.homPage = totalPages;

    const start = (state.homPage - 1) * state.homPageSize;
    const end = Math.min(start + state.homPageSize, total);
    const slice = state.homFiltered.slice(start, end);

    document.getElementById("hom-result-badge").textContent = `${fmtInt(total)} registros`;
    document.getElementById("hom-page-info").textContent =
      total > 0 ? `Mostrando ${fmtInt(start + 1)}–${fmtInt(end)} de ${fmtInt(total)}` : "Sin coincidencias";
    document.getElementById("hom-page-num").textContent = `${state.homPage} / ${totalPages}`;
    document.getElementById("hom-prev-btn").disabled = state.homPage <= 1;
    document.getElementById("hom-next-btn").disabled = state.homPage >= totalPages;

    const tbody = document.getElementById("hom-tbody");
    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="11" class="px-6 py-10 text-center font-bold text-slate-500">No se encontraron procedimientos con los filtros aplicados</td></tr>`;
      return;
    }

    tbody.innerHTML = slice
      .map((r) => {
        const cop = exactCop(r.uvb, state.uvbValue);
        const tipoBadge =
          r.tipo === "GRUPO_QUIRURGICO"
            ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200">QX</span>`
            : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300">UVB</span>`;
        const relBadge =
          r.relacion === "1:1"
            ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-300">1:1</span>`
            : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-300">1:N</span>`;

        return `
          <tr class="hover:bg-amber-50/50 transition-colors">
            <td class="px-4 py-2.5 font-mono-num font-extrabold text-[#0F2C59] dark:text-amber-300">
              <button type="button" data-detail-id="${r.id}" class="hover:underline text-left">${escHtml(r.cups)}</button>
            </td>
            <td class="px-4 py-2.5 max-w-xs truncate font-medium" title="${escHtml(r.descCups)}">${escHtml(r.descCups)}</td>
            <td class="px-3 py-2.5 font-mono-num font-bold">${escHtml(r.soat)}</td>
            <td class="px-4 py-2.5 max-w-xs truncate text-slate-600 dark:text-slate-400" title="${escHtml(r.descSoat)}">${escHtml(r.descSoat)}</td>
            <td class="px-3 py-2.5 text-center">${tipoBadge}</td>
            <td class="px-3 py-2.5 text-center font-mono-num font-bold">${r.grupo ? escHtml(r.grupo) : "—"}</td>
            <td class="px-3 py-2.5 text-right font-mono-num font-semibold">${fmtUVB(r.uvb)}</td>
            <td class="px-4 py-2.5 text-right font-mono-num font-extrabold text-[#0F2C59] dark:text-white">${fmtCOP(cop)}</td>
            <td class="px-3 py-2.5 text-center font-bold">${escHtml(r.rips || "—")}</td>
            <td class="px-3 py-2.5 text-center">${relBadge}</td>
            <td class="px-3 py-2.5 text-center">
              <button type="button" data-add-id="${r.id}" class="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#0F2C59] text-white hover:bg-[#1C4480] dark:bg-amber-400 dark:text-slate-950 font-extrabold" title="Agregar al Liquidador">+</button>
            </td>
          </tr>`;
      })
      .join("");
  };

  // ------------------------------------------------------------------------
  // 9. VISTA 3: SIMULADOR DE GRUPOS QUIRÚRGICOS
  // ------------------------------------------------------------------------
  const renderSurgicalSimulator = () => {
    const pillGrid = document.getElementById("qx-pill-grid");
    pillGrid.innerHTML = DATA.gruposQx
      .map((g) => {
        const isSpec = g.tipo === "ESPECIAL";
        const isSel = g.grupo === state.selectedQx;
        return `
          <button type="button" data-qx-pick="${g.grupo}" class="qx-pill ${isSpec ? "is-special" : ""} ${
          isSel ? "is-selected" : ""
        } py-2.5 px-2 rounded-xl text-center font-mono-num font-extrabold text-xs">
            ${isSpec ? "ESP " : "G"}${g.grupo}
          </button>`;
      })
      .join("");

    pillGrid.querySelectorAll("[data-qx-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedQx = btn.dataset.qxPick;
        renderSurgicalSimulator();
      });
    });

    const g = QX_MAP.get(state.selectedQx) || DATA.gruposQx[0];
    const totalCop = exactCop(g.totalUvb, state.uvbValue);
    const cupsCnt = QX_COUNT_MAP.get(g.grupo) || 0;

    document.getElementById("sim-qx-title").textContent =
      g.tipo === "ESPECIAL" ? `Grupo Especial ${g.grupo}` : `Grupo ${g.grupo}`;
    document.getElementById("sim-qx-badge").textContent = g.tipo;
    document.getElementById("sim-qx-uvb").textContent = `${fmtUVB(g.totalUvb)} UVB`;
    document.getElementById("sim-qx-cop").textContent = fmtCOP(totalCop);
    document.getElementById("sim-qx-cups-count").textContent = `${fmtInt(cupsCnt)} CUPS vinculados`;
    document.getElementById("sim-qx-mat-rule").textContent =
      g.mat.regla === "AL_CONSUMO" ? "Materiales al consumo real" : "Tarifa fija completa";

    const comps = [
      { label: "Cirujano", cod: g.cir.cod, uvb: g.cir.uvb, color: "#0f2c59" },
      { label: "Anestesiólogo", cod: g.ane.cod, uvb: g.ane.uvb, color: "#2b6777" },
      { label: "Ayudantía Qx", cod: g.ayu.cod || "No aplica", uvb: g.ayu.uvb, color: "#d4a017" },
      { label: "Derechos Sala", cod: g.sal.cod, uvb: g.sal.uvb, color: "#3b82f6" },
      { label: "Materiales", cod: g.mat.cod || "Al consumo", uvb: g.mat.uvb, color: "#9e2a2b" }
    ];

    document.getElementById("sim-components-grid").innerHTML = comps
      .map((c) => {
        const isConsumo = c.uvb === null;
        const copVal = isConsumo ? null : exactCop(c.uvb, state.uvbValue);
        const pct = isConsumo || g.totalUvb === 0 ? 0 : ((c.uvb / g.totalUvb) * 100).toFixed(1);
        return `
          <div class="rounded-xl p-3.5 bg-white/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2" style="border-top: 3px solid ${c.color}">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">${c.label}</span>
              <span class="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${c.cod}</span>
            </div>
            <div>
              <div class="font-mono-num text-sm font-extrabold text-slate-900 dark:text-white">${isConsumo ? "Al consumo" : fmtCOP(copVal)}</div>
              <div class="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400">${isConsumo ? "Real" : `${fmtUVB(c.uvb)} UVB · ${pct}%`}</div>
            </div>
          </div>`;
      })
      .join("");

    document.getElementById("sim-proportion-bar").innerHTML = comps
      .filter((c) => c.uvb !== null && c.uvb > 0)
      .map((c) => {
        const w = (c.uvb / g.totalUvb) * 100;
        return `<div class="qx-bar-segment h-full" style="width:${w}%;background:${c.color}" title="${c.label}: ${w.toFixed(1)}%"></div>`;
      })
      .join("");

    renderSurgicalTables();
  };

  const renderSurgicalTables = () => {
    document.getElementById("qx-matrix-tbody").innerHTML = DATA.gruposQx
      .map((g) => {
        const isSpec = g.tipo === "ESPECIAL";
        const rowCls = isSpec ? "bg-rose-50/60 dark:bg-rose-950/20" : "";
        return `
          <tr class="${rowCls} hover:bg-amber-50/60 transition-colors">
            <td class="px-3 py-2.5 text-center font-mono-num font-extrabold text-[#0F2C59] dark:text-amber-300">${g.grupo}</td>
            <td class="px-3 py-2.5 text-center">
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isSpec ? "bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-200" : "bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-200"}">${g.tipo}</span>
            </td>
            <td class="px-3 py-2.5 text-right font-mono-num">${fmtCOP(exactCop(g.cir.uvb, state.uvbValue))}</td>
            <td class="px-3 py-2.5 text-right font-mono-num">${fmtCOP(exactCop(g.ane.uvb, state.uvbValue))}</td>
            <td class="px-3 py-2.5 text-right font-mono-num">${g.ayu.uvb > 0 ? fmtCOP(exactCop(g.ayu.uvb, state.uvbValue)) : "No aplica"}</td>
            <td class="px-3 py-2.5 text-right font-mono-num">${fmtCOP(exactCop(g.sal.uvb, state.uvbValue))}</td>
            <td class="px-3 py-2.5 text-right font-mono-num">${g.mat.uvb !== null ? fmtCOP(exactCop(g.mat.uvb, state.uvbValue)) : "Al consumo"}</td>
            <td class="px-3 py-2.5 text-right font-mono-num font-bold">${fmtUVB(g.totalUvb)}</td>
            <td class="px-4 py-2.5 text-right font-mono-num font-extrabold text-[#0F2C59] dark:text-amber-300">${fmtCOP(exactCop(g.totalUvb, state.uvbValue))}</td>
          </tr>`;
      })
      .join("");

    document.getElementById("qx-comp-tbody").innerHTML = DATA.complementarios
      .map(
        (c) => `
        <tr class="hover:bg-slate-50/70">
          <td class="px-4 py-2.5 font-mono-num font-bold text-[#0F2C59] dark:text-amber-300">${escHtml(c.cod)}</td>
          <td class="px-4 py-2.5 font-medium">${escHtml(c.cat)}</td>
          <td class="px-4 py-2.5">${escHtml(c.desc)}</td>
          <td class="px-4 py-2.5 text-right font-mono-num font-semibold">${fmtUVB(c.uvb)}</td>
          <td class="px-4 py-2.5 text-right font-mono-num font-extrabold">${fmtCOP(exactCop(c.uvb, state.uvbValue))}</td>
        </tr>`
      )
      .join("");
  };

  // ------------------------------------------------------------------------
  // 10. VISTA 4: TARIFARIO OFICIAL CIRCULAR 047 + EXCEPCIONES
  // ------------------------------------------------------------------------
  const filterTarifario = () => {
    const q = state.tarSearch.trim().toLowerCase();
    state.tarFiltered = TARIFARIO.filter((t) => {
      if (state.tarSec !== "TODAS" && t.sec !== state.tarSec) return false;
      if (q && !t.searchBlob.includes(q)) return false;
      return true;
    });
    state.tarPage = 1;
    renderTarifarioTable();
  };

  const renderTarifarioTable = () => {
    const total = state.tarFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.tarPageSize));
    if (state.tarPage > totalPages) state.tarPage = totalPages;

    const start = (state.tarPage - 1) * state.tarPageSize;
    const end = Math.min(start + state.tarPageSize, total);
    const slice = state.tarFiltered.slice(start, end);

    document.getElementById("tar-count-badge").textContent = `${fmtInt(total)} códigos`;
    document.getElementById("tar-page-info").textContent =
      total > 0 ? `Mostrando ${fmtInt(start + 1)}–${fmtInt(end)} de ${fmtInt(total)}` : "Sin coincidencias";
    document.getElementById("tar-page-num").textContent = `${state.tarPage} / ${totalPages}`;
    document.getElementById("tar-prev-btn").disabled = state.tarPage <= 1;
    document.getElementById("tar-next-btn").disabled = state.tarPage >= totalPages;

    document.getElementById("tar-tbody").innerHTML = slice
      .map((t) => {
        const hasTar = t.uvb !== null;
        return `
          <tr class="hover:bg-amber-50/40">
            <td class="px-4 py-2.5 font-mono-num font-extrabold text-[#0F2C59] dark:text-amber-300">${escHtml(t.cod)}</td>
            <td class="px-4 py-2.5 text-slate-600 dark:text-slate-400">${escHtml(t.sec)}</td>
            <td class="px-4 py-2.5 font-medium">${escHtml(t.desc)}</td>
            <td class="px-4 py-2.5 text-right font-mono-num font-semibold">${hasTar ? fmtUVB(t.uvb) : "Sin tarifa"}</td>
            <td class="px-4 py-2.5 text-right font-mono-num font-extrabold">${hasTar ? fmtCOP(exactCop(t.uvb, state.uvbValue)) : "Sin tarifa"}</td>
            <td class="px-3 py-2.5 text-center">
              ${
                hasTar
                  ? `<button type="button" data-add-tar="${t.id}" class="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#2B6777] text-white hover:bg-teal-800 font-extrabold" title="Agregar al Liquidador">+</button>`
                  : `<span class="text-slate-400">—</span>`
              }
            </td>
          </tr>`;
      })
      .join("");
  };

  const renderAuditExceptions = () => {
    document.getElementById("audit-tbody").innerHTML = DATA.excepciones
      .map(
        (e) => `
        <tr class="bg-rose-50/40 dark:bg-rose-950/20">
          <td class="px-4 py-2.5 font-bold text-[#9E2A2B] dark:text-rose-400">${escHtml(e.hallazgo)}</td>
          <td class="px-4 py-2.5 font-mono-num font-extrabold">${escHtml(e.cups)}</td>
          <td class="px-4 py-2.5">${escHtml(e.descCups)}</td>
          <td class="px-4 py-2.5 font-mono-num font-bold">${escHtml(e.soat)}</td>
          <td class="px-4 py-2.5 font-medium">${escHtml(e.accion)}</td>
        </tr>`
      )
      .join("");
  };

  // ------------------------------------------------------------------------
  // 10B. APARTADO MANUAL SOAT (DECRETO 2423 DE 1996 — SIN HOMOLOGACIÓN CUPS)
  // ------------------------------------------------------------------------
  const renderManualSoatKpis = () => {
    const total = MANUAL_SOAT.length;
    const qx = MANUAL_SOAT.filter((m) => m.tipo === "GRUPO_QUIRURGICO").length;
    const fija = total - qx;
    const anexados = MANUAL_SOAT.filter((m) => m.origen === "ANEXADO").length;

    const elTot = document.getElementById("msoat-kpi-total");
    if (!elTot) return;
    elTot.textContent = fmtInt(total);
    document.getElementById("msoat-kpi-qx").textContent = fmtInt(qx);
    document.getElementById("msoat-kpi-fija").textContent = fmtInt(fija);
    document.getElementById("msoat-kpi-anexados").textContent = fmtInt(anexados);
  };

  const populateManualSoatArtDropdown = () => {
    const artSel = document.getElementById("msoat-filter-art");
    if (!artSel) return;
    const prev = state.msoatArt;
    const entries = Object.entries(ARTICULOS_SOAT)
      .filter(([, v]) => state.msoatCap === "TODOS" || v[0] === state.msoatCap)
      .sort((a, b) => Number(a[0]) - Number(b[0]));

    artSel.innerHTML = `<option value="TODOS">Artículo / Especialidad: Todos</option>` +
      entries.map(([k, v]) => `<option value="${k}">${escHtml(v[1])}</option>`).join("");

    if (prev !== "TODOS" && entries.some(([k]) => k === prev)) {
      artSel.value = prev;
    } else {
      state.msoatArt = "TODOS";
      artSel.value = "TODOS";
    }
  };

  const filterManualSoat = () => {
    const q = state.msoatSearch.trim().toLowerCase();
    const terms = q ? q.split(/\s+/) : [];

    state.msoatFiltered = MANUAL_SOAT.filter((m) => {
      if (state.msoatCap !== "TODOS" && m.cap !== state.msoatCap) return false;
      if (state.msoatArt !== "TODOS" && String(m.art) !== state.msoatArt) return false;
      if (state.msoatGrupo === "SOLO_QX" && m.tipo !== "GRUPO_QUIRURGICO") return false;
      if (state.msoatGrupo === "SOLO_UVB" && m.tipo !== "TARIFA_FIJA_UVB") return false;
      if (
        state.msoatGrupo !== "TODOS" &&
        state.msoatGrupo !== "SOLO_QX" &&
        state.msoatGrupo !== "SOLO_UVB" &&
        m.grupo !== state.msoatGrupo
      ) {
        return false;
      }
      if (state.msoatOrigen !== "TODOS" && m.origen !== state.msoatOrigen) return false;
      for (const t of terms) {
        if (!m.searchBlob.includes(t)) return false;
      }
      return true;
    });

    sortManualSoat();
    state.msoatPage = 1;
    renderManualSoatTable();
  };

  const sortManualSoat = () => {
    const col = state.msoatSortCol;
    const dir = state.msoatSortAsc ? 1 : -1;
    state.msoatFiltered.sort((a, b) => {
      if (col === "uvb" || col === "cop") {
        const av = a.uvb ?? -1;
        const bv = b.uvb ?? -1;
        return (av - bv) * dir;
      }
      if (col === "art") return (a.art - b.art || a.id - b.id) * dir;
      if (col === "clasif") {
        const ac = a.grupo ? Number(a.grupo) * 1000 : (a.smldv ?? -1);
        const bc = b.grupo ? Number(b.grupo) * 1000 : (b.smldv ?? -1);
        return (ac - bc) * dir;
      }
      if (col === "cod") {
        const an = parseFloat(a.cod) || 0;
        const bn = parseFloat(b.cod) || 0;
        return (an - bn || a.cod.localeCompare(b.cod)) * dir;
      }
      return String(a[col] || "").localeCompare(String(b[col] || "")) * dir;
    });
  };

  const renderManualSoatTable = () => {
    const tbody = document.getElementById("msoat-tbody");
    if (!tbody) return;

    const total = state.msoatFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.msoatPageSize));
    if (state.msoatPage > totalPages) state.msoatPage = totalPages;

    const start = (state.msoatPage - 1) * state.msoatPageSize;
    const end = Math.min(start + state.msoatPageSize, total);
    const slice = state.msoatFiltered.slice(start, end);

    document.getElementById("msoat-result-badge").textContent = `${fmtInt(total)} códigos SOAT`;
    document.getElementById("msoat-page-info").textContent =
      total > 0 ? `Mostrando ${fmtInt(start + 1)}–${fmtInt(end)} de ${fmtInt(total)}` : "Sin coincidencias";
    document.getElementById("msoat-page-num").textContent = `${state.msoatPage} / ${totalPages}`;
    document.getElementById("msoat-prev-btn").disabled = state.msoatPage <= 1;
    document.getElementById("msoat-next-btn").disabled = state.msoatPage >= totalPages;

    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="px-6 py-10 text-center font-bold text-slate-500">No se encontraron códigos SOAT con los filtros aplicados</td></tr>`;
      return;
    }

    tbody.innerHTML = slice
      .map((m) => {
        const hasTar = m.uvb !== null && m.uvb !== undefined;
        const cop = hasTar ? exactCop(m.uvb, state.uvbValue) : null;
        const clasifBadge =
          m.tipo === "GRUPO_QUIRURGICO"
            ? `<span class="font-mono-num px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-rose-100 text-rose-900 dark:bg-rose-900/50 dark:text-rose-200">QX ${escHtml(m.grupo)}</span>`
            : m.smldv !== null
              ? `<span class="font-mono-num px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300">${fmtUVB(m.smldv)} SMLDV</span>`
              : `<span class="text-slate-400">—</span>`;

        const origenBadge =
          m.origen === "ANEXADO"
            ? `<span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-300" title="Código faltante incorporado desde el Decreto 2423 de 1996">D.2423 +</span>`
            : `<span class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">Base</span>`;

        return `
          <tr class="hover:bg-amber-50/50 transition-colors">
            <td class="px-4 py-2.5 font-mono-num font-extrabold text-[#0F2C59] dark:text-amber-300">
              <button type="button" data-msoat-detail="${m.id}" class="hover:underline text-left">${escHtml(m.cod)}</button>
            </td>
            <td class="px-3 py-2.5 whitespace-nowrap">
              <span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 me-1">Cap. ${escHtml(m.cap)}</span>
              <span class="font-semibold text-slate-800 dark:text-slate-200">${escHtml(m.artLabel)}</span>
            </td>
            <td class="px-4 py-2.5 max-w-xs truncate text-slate-600 dark:text-slate-400" title="${escHtml(m.sec)}">${escHtml(m.sec)}</td>
            <td class="px-4 py-2.5 max-w-md font-medium text-slate-900 dark:text-white" title="${escHtml(m.desc)}">${escHtml(m.desc)}</td>
            <td class="px-3 py-2.5 text-center whitespace-nowrap">${clasifBadge}</td>
            <td class="px-3 py-2.5 text-right font-mono-num font-semibold">${hasTar ? fmtUVB(m.uvb) : "Sin tarifa"}</td>
            <td class="px-4 py-2.5 text-right font-mono-num font-extrabold text-[#0F2C59] dark:text-white">${hasTar ? fmtCOP(cop) : "Sin tarifa"}</td>
            <td class="px-3 py-2.5 text-center whitespace-nowrap">${origenBadge}</td>
            <td class="px-3 py-2.5 text-center">
              ${
                hasTar
                  ? `<button type="button" data-msoat-add="${m.id}" class="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[#0F2C59] text-white hover:bg-[#1C4480] dark:bg-amber-400 dark:text-slate-950 font-extrabold" title="Agregar código SOAT al Liquidador">+</button>`
                  : `<span class="text-slate-400">—</span>`
              }
            </td>
          </tr>`;
      })
      .join("");
  };

  const openSoatDetailModal = (m) => {
    const modal = document.getElementById("detail-modal");
    document.getElementById("detail-modal-title").textContent = `Manual SOAT · Código ${m.cod} (Decreto 2423 de 1996)`;
    const hasTar = m.uvb !== null && m.uvb !== undefined;
    const cop = hasTar ? exactCop(m.uvb, state.uvbValue) : null;

    let qxHtml = "";
    if (m.grupo && QX_MAP.has(m.grupo)) {
      const g = QX_MAP.get(m.grupo);
      qxHtml = `
        <div class="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div class="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-800 dark:text-slate-200">
            Desglose Exacto Grupo Quirúrgico ${g.grupo} (${g.tipo})
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 text-xs">
            <div><span class="font-bold block text-slate-500">Cirujano</span><span class="font-mono-num font-extrabold">${fmtCOP(exactCop(g.cir.uvb, state.uvbValue))}</span></div>
            <div><span class="font-bold block text-slate-500">Anestesiólogo</span><span class="font-mono-num font-extrabold">${fmtCOP(exactCop(g.ane.uvb, state.uvbValue))}</span></div>
            <div><span class="font-bold block text-slate-500">Ayudantía</span><span class="font-mono-num font-extrabold">${g.ayu.uvb > 0 ? fmtCOP(exactCop(g.ayu.uvb, state.uvbValue)) : "No aplica"}</span></div>
            <div><span class="font-bold block text-slate-500">Derechos Sala</span><span class="font-mono-num font-extrabold">${fmtCOP(exactCop(g.sal.uvb, state.uvbValue))}</span></div>
            <div><span class="font-bold block text-slate-500">Materiales</span><span class="font-mono-num font-extrabold">${g.mat.uvb !== null ? fmtCOP(exactCop(g.mat.uvb, state.uvbValue)) : "Al consumo"}</span></div>
          </div>
        </div>`;
    }

    const noteAlias =
      m.cod === "19547"
        ? `<div class="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Nota normativa: Código oficial Art. 21 Decreto 2423 (19547); en Circular 047 aparece digitado como 119547.</div>`
        : m.cod === "24.2"
          ? `<div class="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Nota normativa: Publicado como 24.2 en Art. 23 Decreto 2423 y 24,2 en Circular 047 (secuencia radiológica 21402).</div>`
          : "";

    document.getElementById("detail-modal-body").innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2">
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-200">Capítulo ${escHtml(m.cap)}</span>
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200">${escHtml(m.artLabel)}</span>
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300">${
            m.tipo === "GRUPO_QUIRURGICO"
              ? `GRUPO QX ${escHtml(m.grupo)}`
              : m.smldv !== null
                ? `${fmtUVB(m.smldv)} SMLDV (D.2423)`
                : "SIN TARIFA"
          }</span>
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold ${
            m.origen === "ANEXADO"
              ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-300"
              : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
          }">${m.origen === "ANEXADO" ? "Anexado Decreto 2423" : "Base Cargada"}</span>
        </div>
        <div class="text-right">
          <div class="font-mono-num text-xs font-bold text-slate-500">${hasTar ? `${fmtUVB(m.uvb)} UVB` : "Sin tarifa"}</div>
          <div class="font-mono-num text-2xl font-extrabold text-[#0F2C59] dark:text-amber-300">${hasTar ? fmtCOP(cop) : "Sin tarifa"}</div>
        </div>
      </div>

      <div class="space-y-2 text-xs">
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
          <span class="font-bold text-slate-500 block">Sección / Subsección Decreto 2423 de 1996</span>
          <span class="font-semibold text-slate-800 dark:text-slate-200">${escHtml(m.sec)}</span>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1">
          <span class="font-bold text-slate-500 block">Descripción Oficial del Procedimiento / Servicio SOAT</span>
          <span class="font-bold text-slate-900 dark:text-white text-sm">${escHtml(m.desc)}</span>
          ${noteAlias}
        </div>
      </div>

      ${qxHtml}

      <div class="flex flex-wrap justify-end gap-2 pt-2">
        <button type="button" id="btn-soat-detail-copy" class="px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Copiar Código SOAT</button>
        ${
          hasTar
            ? `<button type="button" id="btn-soat-detail-add" class="px-4 py-2 text-xs font-bold rounded-xl bg-[#0F2C59] text-white hover:bg-[#1C4480] dark:bg-amber-400 dark:text-slate-950">Agregar al Liquidador</button>`
            : ""
        }
      </div>
    `;

    document.getElementById("btn-soat-detail-copy").addEventListener("click", () => {
      copyText(`${m.cod}\t${m.desc}\t${hasTar ? m.uvb : ""}\t${hasTar ? cop.toFixed(2) : ""}`, "SOAT");
    });
    const addBtn = document.getElementById("btn-soat-detail-add");
    if (addBtn) {
      addBtn.addEventListener("click", () => {
        addToCart({
          key: `MSOAT-${m.cod}`,
          code: `SOAT ${m.cod}`,
          label: m.desc,
          uvb: m.uvb
        });
        closeDetailModal();
      });
    }

    modal.classList.remove("hidden");
    modal.classList.add("flex");
  };

  const exportManualSoatXLSX = async (records, filename) => {
    if (typeof ExcelJS === "undefined") {
      const headers = [
        "codigo_soat", "capitulo_d2423", "articulo_d2423", "especialidad_articulo",
        "seccion_decreto", "descripcion_soat", "tipo_liquidacion", "grupo_qx",
        "smldv_d2423", "tarifa_uvb", "valor_exacto_cop", "origen_registro"
      ];
      const rows = records.map((m) => [
        m.cod, m.cap, m.art, m.artLabel, m.sec, m.desc, m.tipo, m.grupo,
        m.smldv !== null ? m.smldv.toFixed(2) : "",
        m.uvb !== null ? m.uvb.toFixed(2) : "SIN_TARIFA",
        m.uvb !== null ? exactCop(m.uvb, state.uvbValue).toFixed(2) : "SIN_TARIFA",
        m.origen === "ANEXADO" ? "DECRETO_2423_ANEXADO" : "BASE_CARGADA"
      ]);
      downloadCSV(filename.replace(/\.xlsx$/i, ".csv"), headers, rows);
      return;
    }

    showToast("Generando libro Excel (.xlsx) del Manual SOAT...");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Manual SOAT D.2423", {
      properties: { tabColor: { argb: "FF0F2C59" } }
    });

    const qxCount = records.filter((m) => m.tipo === "GRUPO_QUIRURGICO").length;
    const fijaCount = records.length - qxCount;
    const anexCount = records.filter((m) => m.origen === "ANEXADO").length;

    const cols = [
      { header: "CÓDIGO SOAT", key: "cod", width: 15, headerAlign: "center" },
      { header: "CAPÍTULO", key: "cap", width: 12, headerAlign: "center" },
      { header: "ARTÍCULO / ESPECIALIDAD", key: "art", width: 34, headerAlign: "left" },
      { header: "SECCIÓN DECRETO 2423", key: "sec", width: 42, headerAlign: "left" },
      { header: "DESCRIPCIÓN OFICIAL SOAT", key: "desc", width: 58, headerAlign: "left" },
      { header: "MODALIDAD", key: "tipo", width: 20, headerAlign: "center" },
      { header: "GRUPO QX", key: "grp", width: 12, headerAlign: "center" },
      { header: "SMLDV (D.2423)", key: "smldv", width: 15, headerAlign: "right" },
      { header: "TARIFA UVB", key: "uvb", width: 15, headerAlign: "right" },
      { header: "VALOR EXACTO (COP)", key: "cop", width: 22, headerAlign: "right" },
      { header: "ORIGEN", key: "ori", width: 18, headerAlign: "center" }
    ];

    const startRow = setupExecutiveSheet(ws, {
      title: `MANUAL TARIFARIO SOAT — DECRETO 2423 DE 1996 (VIGENCIA ${DATA_YEAR})`,
      subtitle: `Valor UVB Aplicado: ${fmtCOP(state.uvbValue)} COP   |   Códigos Exportados: ${fmtInt(records.length)}   |   Sin Homologación CUPS   |   Generado: ${nowStamp()}`,
      kpiText: `Médico-Quirúrgicos (Cap. III): ${fmtInt(qxCount)}   ·   Tarifas Directas (Cap. IV y V): ${fmtInt(fijaCount)}   ·   Anexados Decreto 2423: ${fmtInt(anexCount)}`,
      columns: cols
    });

    let sumUvb = 0;
    let sumCop = 0;

    records.forEach((m, idx) => {
      const rIdx = startRow + idx;
      const row = ws.getRow(rIdx);
      row.height = 19.5;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      const hasTar = m.uvb !== null && m.uvb !== undefined;
      const copVal = hasTar ? exactCop(m.uvb, state.uvbValue) : null;

      if (hasTar) {
        sumUvb += m.uvb;
        sumCop += copVal;
      }

      row.getCell(1).value = m.cod;
      row.getCell(1).style = p.codeCenter;

      row.getCell(2).value = `Cap. ${m.cap}`;
      row.getCell(2).style = p.center;

      row.getCell(3).value = m.artLabel;
      row.getCell(3).style = p.textBold;

      row.getCell(4).value = m.sec;
      row.getCell(4).style = p.muted;

      row.getCell(5).value = m.desc;
      row.getCell(5).style = p.text;

      row.getCell(6).value = m.tipo === "GRUPO_QUIRURGICO" ? "GRUPO QUIRÚRGICO" : "TARIFA FIJA UVB";
      row.getCell(6).style = m.tipo === "GRUPO_QUIRURGICO" ? XLS_PALETTE.badges.qx : XLS_PALETTE.badges.uvb;

      row.getCell(7).value = m.grupo || "—";
      row.getCell(7).style = m.grupo ? p.codeCenter : p.center;

      row.getCell(8).value = m.smldv !== null ? m.smldv : "—";
      row.getCell(8).style = m.smldv !== null ? p.uvb : p.center;

      row.getCell(9).value = hasTar ? m.uvb : "Sin tarifa";
      row.getCell(9).style = hasTar ? p.uvb : p.center;

      row.getCell(10).value = hasTar ? copVal : "Sin tarifa";
      row.getCell(10).style = hasTar ? p.cop : p.center;

      row.getCell(11).value = m.origen === "ANEXADO" ? "DECRETO 2423 +" : "BASE CARGADA";
      row.getCell(11).style = m.origen === "ANEXADO" ? XLS_PALETTE.badges.green : XLS_PALETTE.badges.slate;
    });

    if (records.length > 0) {
      const endRow = startRow + records.length - 1;
      const totRow = ws.getRow(endRow + 1);
      totRow.height = 24;
      for (let c = 1; c <= cols.length; c++) {
        totRow.getCell(c).style = XLS_PALETTE.total.label;
      }
      totRow.getCell(1).value = "TOTALES VISIBLES";
      totRow.getCell(2).value = { formula: `SUBTOTAL(103,A${startRow}:A${endRow})`, result: records.length };
      totRow.getCell(2).style = XLS_PALETTE.total.center;
      totRow.getCell(5).value = "Sumatoria dinámica (se ajusta al filtrar en Excel)";
      totRow.getCell(9).value = { formula: `SUBTOTAL(109,I${startRow}:I${endRow})`, result: Number(sumUvb.toFixed(2)) };
      totRow.getCell(9).style = XLS_PALETTE.total.uvb;
      totRow.getCell(10).value = { formula: `SUBTOTAL(109,J${startRow}:J${endRow})`, result: Number(sumCop.toFixed(2)) };
      totRow.getCell(10).style = XLS_PALETTE.total.cop;
    }

    appendSummaryAndQxSheet(wb, `RESUMEN EJECUTIVO — MANUAL TARIFARIO SOAT (DECRETO 2423 DE 1996)`, [
      ["Norma Base", "Decreto 2423 del 31 de diciembre de 1996 + Indexación UVB Circular 047", undefined],
      ["Vigencia Tarifaria", DATA_YEAR, "@"],
      ["Valor UVB Aplicado (COP)", state.uvbValue, "$#,##0.00"],
      ["Total Códigos SOAT Exportados", records.length, "#,##0"],
      ["Cap. III — Médico-Quirúrgicos (Art. 03–20)", qxCount, "#,##0"],
      ["Cap. IV y V — Tarifas Directas (Art. 21–64)", fijaCount, "#,##0"],
      ["Códigos Faltantes Incorporados del Decreto 2423", anexCount, "#,##0"],
      ["Sumatoria Total Exacta (COP)", Number(sumCop.toFixed(2)), "$#,##0.00"],
      ["Fecha y Hora de Generación", nowStamp(), undefined]
    ]);

    await saveExcelWorkbook(wb, filename);
  };

  // ------------------------------------------------------------------------
  // 11. MODALES (SPOTLIGHT CTRL+K + FICHA DETALLADA CUPS)
  // ------------------------------------------------------------------------
  const openSpotlight = () => {
    const modal = document.getElementById("spotlight-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    const inp = document.getElementById("spotlight-input");
    inp.value = "";
    inp.focus();
    renderSpotlightResults("");
  };

  const closeSpotlight = () => {
    const modal = document.getElementById("spotlight-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  };

  const renderSpotlightResults = (q) => {
    const term = q.trim().toLowerCase();
    const list = term
      ? RECORDS.filter((r) => r.searchBlob.includes(term)).slice(0, 14)
      : RECORDS.slice(0, 8);
    const soatOnlyList = term
      ? MANUAL_SOAT.filter((m) => m.searchBlob.includes(term)).slice(0, 8)
      : [];

    const box = document.getElementById("spotlight-results");
    if (list.length === 0 && soatOnlyList.length === 0) {
      box.innerHTML = `<div class="py-8 text-center text-xs font-bold text-slate-500">Sin coincidencias</div>`;
      return;
    }

    const cupsHtml = list
      .map(
        (r) => `
        <div class="py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-lg cursor-pointer" data-spot-id="${r.id}">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-mono-num text-xs font-extrabold text-[#0F2C59] dark:text-amber-300">${escHtml(r.cups)}</span>
              <span class="font-mono-num text-[11px] font-bold text-slate-500">SOAT ${escHtml(r.soat)}</span>
              ${r.grupo ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200">Qx ${r.grupo}</span>` : ""}
            </div>
            <div class="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">${escHtml(r.descCups)}</div>
          </div>
          <div class="text-right shrink-0">
            <div class="font-mono-num text-xs font-extrabold text-[#0F2C59] dark:text-amber-300">${fmtCOP(exactCop(r.uvb, state.uvbValue))}</div>
            <div class="font-mono-num text-[10px] text-slate-500">${fmtUVB(r.uvb)} UVB</div>
          </div>
        </div>`
      )
      .join("");

    const msoatHtml = soatOnlyList.length
      ? `<div class="pt-2 pb-1 px-2 text-[10px] font-extrabold uppercase tracking-wider text-[#2B6777] dark:text-teal-300">Manual SOAT · Decreto 2423 (Sin Homologación)</div>` +
        soatOnlyList
          .map((m) => {
            const hasTar = m.uvb !== null && m.uvb !== undefined;
            return `
            <div class="py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-amber-50/60 dark:hover:bg-slate-800/70 rounded-lg cursor-pointer" data-spot-msoat="${m.id}">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono-num text-xs font-extrabold text-[#0F2C59] dark:text-amber-300">SOAT ${escHtml(m.cod)}</span>
                  <span class="text-[10px] font-bold text-slate-500">${escHtml(m.artLabel)}</span>
                  ${m.grupo ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-200">Qx ${escHtml(m.grupo)}</span>` : ""}
                  ${m.origen === "ANEXADO" ? `<span class="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-300">D.2423 +</span>` : ""}
                </div>
                <div class="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">${escHtml(m.desc)}</div>
              </div>
              <div class="text-right shrink-0">
                <div class="font-mono-num text-xs font-extrabold text-[#0F2C59] dark:text-amber-300">${hasTar ? fmtCOP(exactCop(m.uvb, state.uvbValue)) : "Sin tarifa"}</div>
                <div class="font-mono-num text-[10px] text-slate-500">${hasTar ? `${fmtUVB(m.uvb)} UVB` : "—"}</div>
              </div>
            </div>`;
          })
          .join("")
      : "";

    box.innerHTML = cupsHtml + msoatHtml;

    box.querySelectorAll("[data-spot-id]").forEach((row) => {
      row.addEventListener("click", () => {
        const rec = RECORDS[Number(row.dataset.spotId)];
        closeSpotlight();
        if (rec) openDetailModal(rec);
      });
    });

    box.querySelectorAll("[data-spot-msoat]").forEach((row) => {
      row.addEventListener("click", () => {
        const m = MANUAL_SOAT[Number(row.dataset.spotMsoat)];
        closeSpotlight();
        if (m) openSoatDetailModal(m);
      });
    });
  };

  const openDetailModal = (rec) => {
    const modal = document.getElementById("detail-modal");
    document.getElementById("detail-modal-title").textContent = `CUPS ${rec.cups} · SOAT ${rec.soat}`;
    const cop = exactCop(rec.uvb, state.uvbValue);

    let qxHtml = "";
    if (rec.grupo && QX_MAP.has(rec.grupo)) {
      const g = QX_MAP.get(rec.grupo);
      qxHtml = `
        <div class="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div class="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-800 dark:text-slate-200">
            Desglose Exacto Grupo Quirúrgico ${g.grupo} (${g.tipo})
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 text-xs">
            <div><span class="font-bold block text-slate-500">Cirujano</span><span class="font-mono-num font-extrabold">${fmtCOP(exactCop(g.cir.uvb, state.uvbValue))}</span></div>
            <div><span class="font-bold block text-slate-500">Anestesiólogo</span><span class="font-mono-num font-extrabold">${fmtCOP(exactCop(g.ane.uvb, state.uvbValue))}</span></div>
            <div><span class="font-bold block text-slate-500">Ayudantía</span><span class="font-mono-num font-extrabold">${g.ayu.uvb > 0 ? fmtCOP(exactCop(g.ayu.uvb, state.uvbValue)) : "No aplica"}</span></div>
            <div><span class="font-bold block text-slate-500">Derechos Sala</span><span class="font-mono-num font-extrabold">${fmtCOP(exactCop(g.sal.uvb, state.uvbValue))}</span></div>
            <div><span class="font-bold block text-slate-500">Materiales</span><span class="font-mono-num font-extrabold">${g.mat.uvb !== null ? fmtCOP(exactCop(g.mat.uvb, state.uvbValue)) : "Al consumo"}</span></div>
          </div>
        </div>`;
    }

    document.getElementById("detail-modal-body").innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap gap-2">
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200">${rec.tipo === "GRUPO_QUIRURGICO" ? `GRUPO QX ${rec.grupo}` : "TARIFA FIJA UVB"}</span>
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">RIPS: ${rec.rips || "N/A"}</span>
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200">${rec.cobertura || "N/A"}</span>
          <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-300">Relación ${rec.relacion}</span>
        </div>
        <div class="text-right">
          <div class="font-mono-num text-xs font-bold text-slate-500">${fmtUVB(rec.uvb)} UVB</div>
          <div class="font-mono-num text-2xl font-extrabold text-[#0F2C59] dark:text-amber-300">${fmtCOP(cop)}</div>
        </div>
      </div>

      <div class="space-y-2 text-xs">
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
          <span class="font-bold text-slate-500 block">Descripción CUPS</span>
          <span class="font-bold text-slate-900 dark:text-white">${escHtml(rec.descCups)}</span>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
          <span class="font-bold text-slate-500 block">Descripción SOAT (Circular 047)</span>
          <span class="font-semibold text-slate-800 dark:text-slate-200">${escHtml(rec.descSoat)}</span>
        </div>
      </div>

      ${qxHtml}

      <div class="flex flex-wrap justify-end gap-2 pt-2">
        <button type="button" id="btn-detail-copy" class="px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Copiar CUPS · SOAT</button>
        <button type="button" id="btn-detail-add" class="px-4 py-2 text-xs font-bold rounded-xl bg-[#0F2C59] text-white hover:bg-[#1C4480] dark:bg-amber-400 dark:text-slate-950">Agregar al Liquidador</button>
      </div>
    `;

    document.getElementById("btn-detail-copy").addEventListener("click", () => {
      copyText(`${rec.cups}\t${rec.soat}\t${rec.uvb}\t${cop.toFixed(2)}`, "Registro");
    });
    document.getElementById("btn-detail-add").addEventListener("click", () => {
      addToCart({
        key: `CUPS-${rec.cups}-${rec.soat}`,
        code: `${rec.cups} / ${rec.soat}`,
        label: rec.descCups,
        uvb: rec.uvb
      });
      closeDetailModal();
    });

    modal.classList.remove("hidden");
    modal.classList.add("flex");
  };

  const closeDetailModal = () => {
    const modal = document.getElementById("detail-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  };

  // ------------------------------------------------------------------------
  // 12. LIQUIDADOR RÁPIDO (FLOWBITE DRAWER)
  // ------------------------------------------------------------------------
  const addToCart = (item) => {
    const existing = state.cart.find((c) => c.key === item.key);
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({ ...item, qty: 1 });
    }
    renderCart();
    showToast(`Agregado al Liquidador: ${item.code}`);
  };

  const renderCart = () => {
    const listEl = document.getElementById("drawer-items-list");
    const totalCount = state.cart.reduce((s, c) => s + c.qty, 0);
    document.getElementById("drawer-count-badge").textContent = String(totalCount);

    if (state.cart.length === 0) {
      listEl.innerHTML = `<div class="py-12 text-center text-xs font-semibold text-slate-400">Agrega procedimientos con el botón + para liquidar exactamente</div>`;
      document.getElementById("drawer-total-uvb").textContent = "0.00 UVB";
      document.getElementById("drawer-total-cop").textContent = "$0.00";
      return;
    }

    let sumUvbCents = 0;
    listEl.innerHTML = state.cart
      .map((c, idx) => {
        const lineUvb = (Math.round(c.uvb * 100) * c.qty) / 100;
        const lineCop = exactCop(lineUvb, state.uvbValue);
        sumUvbCents += Math.round(c.uvb * 100) * c.qty;

        return `
          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="font-mono-num text-xs font-extrabold text-[#0F2C59] dark:text-amber-300">${escHtml(c.code)}</div>
                <div class="text-xs font-semibold text-slate-700 dark:text-slate-200 line-clamp-2">${escHtml(c.label)}</div>
              </div>
              <button type="button" data-cart-del="${idx}" class="text-rose-600 hover:text-rose-800 text-xs font-extrabold px-1">✕</button>
            </div>
            <div class="flex items-center justify-between">
              <div class="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden">
                <button type="button" data-cart-dec="${idx}" class="px-2 py-0.5 text-xs font-bold bg-white dark:bg-slate-900">−</button>
                <span class="px-2.5 py-0.5 text-xs font-mono-num font-bold">${c.qty}</span>
                <button type="button" data-cart-inc="${idx}" class="px-2 py-0.5 text-xs font-bold bg-white dark:bg-slate-900">+</button>
              </div>
              <div class="text-right">
                <div class="font-mono-num text-xs font-extrabold text-slate-900 dark:text-white">${fmtCOP(lineCop)}</div>
                <div class="font-mono-num text-[10px] text-slate-500">${fmtUVB(lineUvb)} UVB</div>
              </div>
            </div>
          </div>`;
      })
      .join("");

    const totalUvb = sumUvbCents / 100;
    const totalCop = exactCop(totalUvb, state.uvbValue);
    document.getElementById("drawer-total-uvb").textContent = `${fmtUVB(totalUvb)} UVB`;
    document.getElementById("drawer-total-cop").textContent = fmtCOP(totalCop);

    listEl.querySelectorAll("[data-cart-inc]").forEach((b) =>
      b.addEventListener("click", () => {
        state.cart[Number(b.dataset.cartInc)].qty += 1;
        renderCart();
      })
    );
    listEl.querySelectorAll("[data-cart-dec]").forEach((b) =>
      b.addEventListener("click", () => {
        const i = Number(b.dataset.cartDec);
        if (state.cart[i].qty > 1) state.cart[i].qty -= 1;
        else state.cart.splice(i, 1);
        renderCart();
      })
    );
    listEl.querySelectorAll("[data-cart-del]").forEach((b) =>
      b.addEventListener("click", () => {
        state.cart.splice(Number(b.dataset.cartDel), 1);
        renderCart();
      })
    );
  };

  // ------------------------------------------------------------------------
  // 13. RECÁLCULO GLOBAL AL CAMBIAR UVB
  // ------------------------------------------------------------------------
  const recalculateAll = () => {
    updateDashboardFilters();
    renderQuickCups(document.getElementById("quick-cups-input").value);
    renderHomologadorTable();
    renderManualSoatTable();
    renderSurgicalSimulator();
    renderTarifarioTable();
    renderCart();
    renderCharts();
  };

  // ------------------------------------------------------------------------
  // 14. INICIALIZACIÓN Y EVENTOS
  // ------------------------------------------------------------------------
  const initDropdownOptions = () => {
    const grpSel = document.getElementById("hom-filter-grupo");
    const mGrpSel = document.getElementById("msoat-filter-grupo");
    DATA.gruposQx.forEach((g) => {
      const opt = document.createElement("option");
      opt.value = g.grupo;
      opt.textContent = g.tipo === "ESPECIAL" ? `Grupo Especial ${g.grupo}` : `Grupo ${g.grupo}`;
      grpSel.appendChild(opt);
      if (mGrpSel) {
        const mOpt = document.createElement("option");
        mOpt.value = g.grupo;
        mOpt.textContent = g.tipo === "ESPECIAL" ? `Esp. ${g.grupo}` : `G${g.grupo}`;
        mGrpSel.appendChild(mOpt);
      }
    });

    populateManualSoatArtDropdown();

    const secSel = document.getElementById("tar-filter-sec");
    const uniqueSecs = [...new Set(TARIFARIO.map((t) => t.sec))].sort();
    uniqueSecs.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      secSel.appendChild(opt);
    });
  };

  const initYearDisplay = () => {
    document.title = `Homologador CUPS a SOAT ${CALENDAR_YEAR} — Circular Externa 047`;
    document.getElementById("calendar-year").textContent = String(CALENDAR_YEAR);
    document.getElementById("data-year-badge").textContent = `TARIFAS ${DATA_YEAR}`;
    document.getElementById("data-validity-year").textContent = String(DATA_YEAR);

    if (CALENDAR_YEAR !== DATA_YEAR) {
      const warning = document.getElementById("year-data-warning");
      warning.textContent =
        `El año calendario es ${CALENDAR_YEAR}, pero las tarifas y la UVB cargadas corresponden a ${DATA_YEAR} (Circular 047). ` +
        "Actualizar el año del encabezado no actualiza los datos tarifarios.";
      warning.classList.remove("hidden");
    }
  };

  const bindEvents = () => {
    // Bottom Navigation Tabs
    document.querySelectorAll(".dock-btn[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    // Dynamic UVB Input
    const uvbInput = document.getElementById("uvb-input");
    uvbInput.addEventListener("input", () => {
      const v = parseFloat(uvbInput.value);
      if (!Number.isNaN(v) && v > 0) {
        state.uvbValue = v;
        recalculateAll();
      }
    });

    document.getElementById("btn-reset-uvb").addEventListener("click", () => {
      state.uvbValue = DATA.meta.uvbBase || 12110;
      uvbInput.value = String(state.uvbValue);
      recalculateAll();
      showToast("UVB restaurada a $12,110.00");
    });

    // Dark / Light Theme
    document.getElementById("btn-theme-toggle").addEventListener("click", () => {
      applyTheme(!state.darkMode);
    });

    // Dashboard Filters
    ["tipo", "cob", "rips", "rel"].forEach((k) => {
      const el = document.getElementById(`dash-filter-${k}`);
      el.addEventListener("change", () => {
        state[`dash${k.charAt(0).toUpperCase() + k.slice(1)}`] = el.value;
        updateDashboardFilters();
      });
    });

    document.getElementById("btn-clear-dash-filters").addEventListener("click", () => {
      state.dashTipo = "TODOS";
      state.dashCob = "TODOS";
      state.dashRips = "TODOS";
      state.dashRel = "TODOS";
      ["tipo", "cob", "rips", "rel"].forEach((k) => {
        document.getElementById(`dash-filter-${k}`).value = "TODOS";
      });
      updateDashboardFilters();
    });

    document.getElementById("btn-export-filtered-dash").addEventListener("click", () => {
      exportRecordsXLSX(state.dashFiltered, `Plano_CUPS_SOAT_${DATA_YEAR}_Tablero_Exacto.xlsx`);
    });

    // Quick CUPS Lookup
    document.getElementById("quick-cups-input").addEventListener("input", (e) => {
      renderQuickCups(e.target.value);
    });

    document.getElementById("btn-quick-add-cart").addEventListener("click", () => {
      if (!activeQuickRecord) return;
      addToCart({
        key: `CUPS-${activeQuickRecord.cups}-${activeQuickRecord.soat}`,
        code: `${activeQuickRecord.cups} / ${activeQuickRecord.soat}`,
        label: activeQuickRecord.descCups,
        uvb: activeQuickRecord.uvb
      });
    });

    // Homologador Explorer Events
    let homTimer = null;
    document.getElementById("hom-search").addEventListener("input", (e) => {
      clearTimeout(homTimer);
      homTimer = setTimeout(() => {
        state.homSearch = e.target.value;
        filterHomologador();
      }, 110);
    });

    [
      ["hom-filter-tipo", "homTipo"],
      ["hom-filter-grupo", "homGrupo"],
      ["hom-filter-rips", "homRips"],
      ["hom-filter-cob", "homCob"],
      ["hom-filter-rel", "homRel"]
    ].forEach(([id, key]) => {
      document.getElementById(id).addEventListener("change", (e) => {
        state[key] = e.target.value;
        filterHomologador();
      });
    });

      document.querySelectorAll("#view-homologador .sortable-th").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.dataset.sort;
        if (state.homSortCol === col) state.homSortAsc = !state.homSortAsc;
        else {
          state.homSortCol = col;
          state.homSortAsc = true;
        }
        state.homPage = 1;
        sortHomologador();
        renderHomologadorTable();
      });
    });

    document.getElementById("hom-page-size").addEventListener("change", (e) => {
      state.homPageSize = Number(e.target.value);
      state.homPage = 1;
      renderHomologadorTable();
      document.getElementById("homologador-table-card").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
    document.getElementById("hom-prev-btn").addEventListener("click", () => {
      if (state.homPage > 1) {
        state.homPage -= 1;
        renderHomologadorTable();
      }
    });
    document.getElementById("hom-next-btn").addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(state.homFiltered.length / state.homPageSize));
      if (state.homPage < totalPages) {
        state.homPage += 1;
        renderHomologadorTable();
      }
    });

    document.getElementById("hom-tbody").addEventListener("click", (e) => {
      const detailBtn = e.target.closest("[data-detail-id]");
      if (detailBtn) {
        openDetailModal(RECORDS[Number(detailBtn.dataset.detailId)]);
        return;
      }
      const addBtn = e.target.closest("[data-add-id]");
      if (addBtn) {
        const rec = RECORDS[Number(addBtn.dataset.addId)];
        addToCart({
          key: `CUPS-${rec.cups}-${rec.soat}`,
          code: `${rec.cups} / ${rec.soat}`,
          label: rec.descCups,
          uvb: rec.uvb
        });
      }
    });

    document.getElementById("btn-export-hom-csv").addEventListener("click", () => {
      exportRecordsXLSX(state.homFiltered, `Plano_CUPS_SOAT_${DATA_YEAR}_Filtrado_Exacto.xlsx`);
    });

    // Manual SOAT Puro (Decreto 2423 de 1996) Events
    let msoatTimer = null;
    document.getElementById("msoat-search").addEventListener("input", (e) => {
      clearTimeout(msoatTimer);
      msoatTimer = setTimeout(() => {
        state.msoatSearch = e.target.value;
        filterManualSoat();
      }, 100);
    });

    document.getElementById("msoat-filter-cap").addEventListener("change", (e) => {
      state.msoatCap = e.target.value;
      populateManualSoatArtDropdown();
      filterManualSoat();
    });

    [
      ["msoat-filter-art", "msoatArt"],
      ["msoat-filter-grupo", "msoatGrupo"],
      ["msoat-filter-origen", "msoatOrigen"]
    ].forEach(([id, key]) => {
      document.getElementById(id).addEventListener("change", (e) => {
        state[key] = e.target.value;
        filterManualSoat();
      });
    });

    document.getElementById("btn-msoat-kpi-anexados").addEventListener("click", () => {
      const nextVal = state.msoatOrigen === "ANEXADO" ? "TODOS" : "ANEXADO";
      state.msoatOrigen = nextVal;
      document.getElementById("msoat-filter-origen").value = nextVal;
      filterManualSoat();
      showToast(
        nextVal === "ANEXADO"
          ? "Mostrando los 113 códigos faltantes anexados del Decreto 2423"
          : "Mostrando los 3,281 códigos completos del Manual SOAT"
      );
    });

    document.querySelectorAll(".msoat-sortable-th").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.dataset.msort;
        if (state.msoatSortCol === col) state.msoatSortAsc = !state.msoatSortAsc;
        else {
          state.msoatSortCol = col;
          state.msoatSortAsc = true;
        }
        state.msoatPage = 1;
        sortManualSoat();
        renderManualSoatTable();
      });
    });

    document.getElementById("msoat-page-size").addEventListener("change", (e) => {
      state.msoatPageSize = Number(e.target.value);
      state.msoatPage = 1;
      renderManualSoatTable();
      document.getElementById("msoat-table-card").scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });

    document.getElementById("msoat-prev-btn").addEventListener("click", () => {
      if (state.msoatPage > 1) {
        state.msoatPage -= 1;
        renderManualSoatTable();
      }
    });

    document.getElementById("msoat-next-btn").addEventListener("click", () => {
      const totalPages = Math.max(1, Math.ceil(state.msoatFiltered.length / state.msoatPageSize));
      if (state.msoatPage < totalPages) {
        state.msoatPage += 1;
        renderManualSoatTable();
      }
    });

    document.getElementById("msoat-tbody").addEventListener("click", (e) => {
      const detailBtn = e.target.closest("[data-msoat-detail]");
      if (detailBtn) {
        openSoatDetailModal(MANUAL_SOAT[Number(detailBtn.dataset.msoatDetail)]);
        return;
      }
      const addBtn = e.target.closest("[data-msoat-add]");
      if (addBtn) {
        const m = MANUAL_SOAT[Number(addBtn.dataset.msoatAdd)];
        if (m && m.uvb !== null) {
          addToCart({
            key: `MSOAT-${m.cod}`,
            code: `SOAT ${m.cod}`,
            label: m.desc,
            uvb: m.uvb
          });
        }
      }
    });

    document.getElementById("btn-export-msoat-csv").addEventListener("click", () => {
      exportManualSoatXLSX(state.msoatFiltered, `Manual_SOAT_Decreto_2423_${DATA_YEAR}_Exacto.xlsx`);
    });

    // Surgical View Events
    document.getElementById("btn-add-qx-drawer").addEventListener("click", () => {
      const g = QX_MAP.get(state.selectedQx);
      if (!g) return;
      addToCart({
        key: `QX-${g.grupo}`,
        code: `GRUPO QX ${g.grupo}`,
        label: `Liquidación Tarifa Fija ${g.tipo} (${g.mat.regla === "AL_CONSUMO" ? "Sin materiales" : "Completa"})`,
        uvb: g.totalUvb
      });
    });

    document.getElementById("btn-export-qx-csv").addEventListener("click", () => {
      exportSurgicalMatrixXLSX(`Grupos_Quirurgicos_SOAT_${DATA_YEAR}_Exacto.xlsx`);
    });

    // Tarifario Events
    const btnExportTar = document.getElementById("btn-export-tar-xlsx");
    if (btnExportTar) {
      btnExportTar.addEventListener("click", () => {
        exportTarifarioXLSX(state.tarFiltered, `Tarifario_Circular_047_${DATA_YEAR}_Exacto.xlsx`);
      });
    }
    let tarTimer = null;
    document.getElementById("tar-search").addEventListener("input", (e) => {
      clearTimeout(tarTimer);
      tarTimer = setTimeout(() => {
        state.tarSearch = e.target.value;
        filterTarifario();
      }, 100);
    });
    document.getElementById("tar-filter-sec").addEventListener("change", (e) => {
      state.tarSec = e.target.value;
      filterTarifario();
    });
    document.getElementById("tar-prev-btn").addEventListener("click", () => {
      if (state.tarPage > 1) {
        state.tarPage -= 1;
        renderTarifarioTable();
      }
    });
    document.getElementById("tar-next-btn").addEventListener("click", () => {
      state.tarPage += 1;
      renderTarifarioTable();
    });
    document.getElementById("tar-tbody").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-add-tar]");
      if (!btn) return;
      const t = TARIFARIO[Number(btn.dataset.addTar)];
      if (t && t.uvb !== null) {
        addToCart({
          key: `TAR-${t.cod}`,
          code: `SOAT ${t.cod}`,
          label: t.desc,
          uvb: t.uvb
        });
      }
    });

    // Spotlight & Detail Modals
    document.getElementById("btn-open-spotlight").addEventListener("click", openSpotlight);
    document.getElementById("btn-close-spotlight").addEventListener("click", closeSpotlight);
    document.getElementById("spotlight-modal").addEventListener("click", (e) => {
      if (e.target.id === "spotlight-modal") closeSpotlight();
    });
    document.getElementById("spotlight-input").addEventListener("input", (e) => {
      renderSpotlightResults(e.target.value);
    });

    document.getElementById("btn-close-detail").addEventListener("click", closeDetailModal);
    document.getElementById("detail-modal").addEventListener("click", (e) => {
      if (e.target.id === "detail-modal") closeDetailModal();
    });

    // Liquidador Drawer Actions
    document.getElementById("btn-drawer-clear").addEventListener("click", () => {
      state.cart = [];
      renderCart();
      showToast("Liquidador vaciado");
    });

    document.getElementById("btn-drawer-export").addEventListener("click", () => {
      if (state.cart.length === 0) {
        showToast("El Liquidador está vacío");
        return;
      }
      exportCartXLSX(`Liquidacion_Rapida_SOAT_${DATA_YEAR}_Exacta.xlsx`);
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openSpotlight();
      } else if (e.key === "Escape") {
        closeSpotlight();
        closeDetailModal();
      } else if (e.altKey) {
        const map = {
          "1": "tablero",
          "2": "homologador",
          "3": "manual-soat",
          "4": "quirurgico",
          "5": "tarifario",
          "6": "manual"
        };
        if (map[e.key]) {
          e.preventDefault();
          switchView(map[e.key]);
        }
      }
    });
  };

  const exportRecordsXLSX = async (records, filename) => {
    if (typeof ExcelJS === "undefined") {
      const headers = [
        "cups", "descripcion_cups", "codigo_soat", "descripcion_soat",
        "tipo_liquidacion", "grupo_qx", "tarifa_uvb", "valor_exacto_cop",
        "rips", "cobertura", "relacion_cups"
      ];
      const rows = records.map((r) => [
        r.cups, r.descCups, r.soat, r.descSoat, r.tipo, r.grupo,
        r.uvb.toFixed(2), exactCop(r.uvb, state.uvbValue).toFixed(2),
        r.rips, r.cobertura, r.relacion
      ]);
      downloadCSV(filename.replace(/\.xlsx$/i, ".csv"), headers, rows);
      return;
    }

    showToast("Generando Plano Excel (.xlsx) con diseño institucional...");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Plano CUPS a SOAT", {
      properties: { tabColor: { argb: "FF0F2C59" } }
    });

    const fijaCnt = records.filter((r) => r.tipo === "TARIFA_FIJA_UVB").length;
    const qxCnt = records.length - fijaCnt;
    const unoCnt = records.filter((r) => r.relacion === "1:1").length;

    const cols = [
      { header: "CÓDIGO CUPS", key: "cups", width: 15, headerAlign: "center" },
      { header: "DESCRIPCIÓN PROCEDIMIENTO CUPS", key: "descCups", width: 52, headerAlign: "left" },
      { header: "CÓDIGO SOAT", key: "soat", width: 14, headerAlign: "center" },
      { header: "DESCRIPCIÓN OFICIAL SOAT", key: "descSoat", width: 48, headerAlign: "left" },
      { header: "TIPO LIQUIDACIÓN", key: "tipo", width: 20, headerAlign: "center" },
      { header: "GRUPO QX", key: "grupo", width: 12, headerAlign: "center" },
      { header: "TARIFA UVB", key: "uvb", width: 15, headerAlign: "right" },
      { header: "VALOR EXACTO (COP)", key: "cop", width: 22, headerAlign: "right" },
      { header: "RIPS", key: "rips", width: 10, headerAlign: "center" },
      { header: "COBERTURA", key: "cob", width: 13, headerAlign: "center" },
      { header: "RELACIÓN", key: "rel", width: 13, headerAlign: "center" }
    ];

    const startRow = setupExecutiveSheet(ws, {
      title: `PLANO HOMOLOGADOR CUPS A SOAT ${DATA_YEAR} — CIRCULAR EXTERNA 047`,
      subtitle: `Valor UVB Aplicado: ${fmtCOP(state.uvbValue)} COP   |   Registros Exportados: ${fmtInt(records.length)}   |   Cálculo Exacto sin Redondeos   |   Generado: ${nowStamp()}`,
      kpiText: `Grupos Quirúrgicos: ${fmtInt(qxCnt)}   ·   Tarifa Fija UVB: ${fmtInt(fijaCnt)}   ·   Relación Directa 1:1: ${fmtInt(unoCnt)}   ·   Múltiple 1:N: ${fmtInt(records.length - unoCnt)}`,
      columns: cols
    });

    let sumUvb = 0;
    let sumCop = 0;
    let minCop = Infinity;
    let maxCop = -Infinity;

    records.forEach((r, idx) => {
      const rIdx = startRow + idx;
      const row = ws.getRow(rIdx);
      row.height = 19.5;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      const copVal = exactCop(r.uvb, state.uvbValue);

      sumUvb += r.uvb;
      sumCop += copVal;
      if (copVal < minCop) minCop = copVal;
      if (copVal > maxCop) maxCop = copVal;

      row.getCell(1).value = r.cups;
      row.getCell(1).style = p.codeCenter;

      row.getCell(2).value = r.descCups;
      row.getCell(2).style = p.textBold;

      row.getCell(3).value = r.soat;
      row.getCell(3).style = p.codeCenter;

      row.getCell(4).value = r.descSoat;
      row.getCell(4).style = p.muted;

      row.getCell(5).value = r.tipo === "GRUPO_QUIRURGICO" ? "GRUPO QUIRÚRGICO" : "TARIFA FIJA UVB";
      row.getCell(5).style = r.tipo === "GRUPO_QUIRURGICO" ? XLS_PALETTE.badges.qx : XLS_PALETTE.badges.uvb;

      row.getCell(6).value = r.grupo || "—";
      row.getCell(6).style = r.grupo ? p.codeCenter : p.center;

      row.getCell(7).value = r.uvb;
      row.getCell(7).style = p.uvb;

      row.getCell(8).value = copVal;
      row.getCell(8).style = p.cop;

      row.getCell(9).value = r.rips || "—";
      row.getCell(9).style = p.center;

      row.getCell(10).value = r.cobertura || "—";
      row.getCell(10).style = r.cobertura === "POS" ? XLS_PALETTE.badges.green : XLS_PALETTE.badges.slate;

      row.getCell(11).value = r.relacion;
      row.getCell(11).style = r.relacion === "1:1" ? XLS_PALETTE.badges.green : XLS_PALETTE.badges.blue;
    });

    if (records.length > 0) {
      const endRow = startRow + records.length - 1;
      const totRow = ws.getRow(endRow + 1);
      totRow.height = 24;
      for (let c = 1; c <= cols.length; c++) {
        totRow.getCell(c).style = XLS_PALETTE.total.label;
      }
      totRow.getCell(1).value = "TOTALES VISIBLES";
      totRow.getCell(2).value = "Sumatoria dinámica (se recalcula al usar filtros en Excel)";
      totRow.getCell(3).value = { formula: `SUBTOTAL(103,A${startRow}:A${endRow})`, result: records.length };
      totRow.getCell(3).style = XLS_PALETTE.total.center;
      totRow.getCell(7).value = { formula: `SUBTOTAL(109,G${startRow}:G${endRow})`, result: Number(sumUvb.toFixed(2)) };
      totRow.getCell(7).style = XLS_PALETTE.total.uvb;
      totRow.getCell(8).value = { formula: `SUBTOTAL(109,H${startRow}:H${endRow})`, result: Number(sumCop.toFixed(2)) };
      totRow.getCell(8).style = XLS_PALETTE.total.cop;
    }

    const avgCop = records.length > 0 ? sumCop / records.length : 0;
    appendSummaryAndQxSheet(wb, `RESUMEN EJECUTIVO — PLANO HOMOLOGADOR CUPS A SOAT ${DATA_YEAR}`, [
      ["Norma Aplicada", "Circular Externa 047 de 2025 · Ministerio de Salud y Protección Social", undefined],
      ["Vigencia Tarifaria", DATA_YEAR, "@"],
      ["Valor UVB Aplicado (COP)", state.uvbValue, "$#,##0.00"],
      ["Total Registros Exportados", records.length, "#,##0"],
      ["Procedimientos por Grupo Quirúrgico", qxCnt, "#,##0"],
      ["Procedimientos con Tarifa Fija UVB", fijaCnt, "#,##0"],
      ["Relación Directa 1:1", unoCnt, "#,##0"],
      ["Relación Múltiple 1:N", records.length - unoCnt, "#,##0"],
      ["Tarifa Mínima Exacta (COP)", records.length > 0 ? minCop : 0, "$#,##0.00"],
      ["Tarifa Promedio Exacta (COP)", Number(avgCop.toFixed(2)), "$#,##0.00"],
      ["Tarifa Máxima Exacta (COP)", records.length > 0 ? maxCop : 0, "$#,##0.00"],
      ["Sumatoria Total Exacta (COP)", Number(sumCop.toFixed(2)), "$#,##0.00"],
      ["Fecha y Hora de Generación", nowStamp(), undefined]
    ]);

    await saveExcelWorkbook(wb, filename);
  };

  const exportSurgicalMatrixXLSX = async (filename) => {
    if (typeof ExcelJS === "undefined") return;
    showToast("Generando Matriz Quirúrgica Excel (.xlsx)...");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Matriz Grupos Quirúrgicos", {
      properties: { tabColor: { argb: "FF9E2A2B" } }
    });

    const cols = [
      { header: "GRUPO QX", key: "g", width: 13, headerAlign: "center" },
      { header: "TIPO GRUPO", key: "tipo", width: 15, headerAlign: "center" },
      { header: "UVB CIRUJANO", key: "ucir", width: 15, headerAlign: "right" },
      { header: "CIRUJANO (COP)", key: "ccir", width: 19, headerAlign: "right" },
      { header: "UVB ANESTESIA", key: "uane", width: 15, headerAlign: "right" },
      { header: "ANESTESIÓLOGO (COP)", key: "cane", width: 20, headerAlign: "right" },
      { header: "UVB AYUDANTÍA", key: "uayu", width: 15, headerAlign: "right" },
      { header: "AYUDANTÍA (COP)", key: "cayu", width: 18, headerAlign: "right" },
      { header: "UVB SALA", key: "usal", width: 14, headerAlign: "right" },
      { header: "DERECHOS SALA (COP)", key: "csal", width: 20, headerAlign: "right" },
      { header: "UVB MATERIALES", key: "umat", width: 16, headerAlign: "right" },
      { header: "MATERIALES (COP)", key: "cmat", width: 19, headerAlign: "right" },
      { header: "TOTAL UVB", key: "utot", width: 15, headerAlign: "right" },
      { header: "TOTAL EXACTO (COP)", key: "ctot", width: 22, headerAlign: "right" }
    ];

    const startRow = setupExecutiveSheet(ws, {
      title: `MATRIZ OFICIAL DE GRUPOS QUIRÚRGICOS SOAT ${DATA_YEAR} — DESGLOSE POR COMPONENTE`,
      subtitle: `Valor UVB Aplicado: ${fmtCOP(state.uvbValue)} COP   |   16 Grupos Quirúrgicos (02–13 Estándar · 20–23 Especial)   |   Generado: ${nowStamp()}`,
      kpiText: `Grupos 02–05: Sin ayudantía   ·   Grupos 06–13: 5 componentes fijos   ·   Grupos 20–23: Materiales al consumo real`,
      columns: cols
    });

    DATA.gruposQx.forEach((g, idx) => {
      const row = ws.getRow(startRow + idx);
      row.height = 20;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      const isSpec = g.tipo === "ESPECIAL";

      row.getCell(1).value = g.grupo;
      row.getCell(1).style = p.codeCenter;
      row.getCell(2).value = g.tipo;
      row.getCell(2).style = isSpec ? XLS_PALETTE.badges.qx : XLS_PALETTE.badges.blue;

      row.getCell(3).value = g.cir.uvb;
      row.getCell(3).style = p.uvb;
      row.getCell(4).value = exactCop(g.cir.uvb, state.uvbValue);
      row.getCell(4).style = p.copMuted;

      row.getCell(5).value = g.ane.uvb;
      row.getCell(5).style = p.uvb;
      row.getCell(6).value = exactCop(g.ane.uvb, state.uvbValue);
      row.getCell(6).style = p.copMuted;

      row.getCell(7).value = g.ayu.uvb > 0 ? g.ayu.uvb : "—";
      row.getCell(7).style = g.ayu.uvb > 0 ? p.uvb : p.center;
      row.getCell(8).value = g.ayu.uvb > 0 ? exactCop(g.ayu.uvb, state.uvbValue) : "No aplica";
      row.getCell(8).style = g.ayu.uvb > 0 ? p.copMuted : p.center;

      row.getCell(9).value = g.sal.uvb;
      row.getCell(9).style = p.uvb;
      row.getCell(10).value = exactCop(g.sal.uvb, state.uvbValue);
      row.getCell(10).style = p.copMuted;

      row.getCell(11).value = g.mat.uvb !== null ? g.mat.uvb : "Consumo";
      row.getCell(11).style = g.mat.uvb !== null ? p.uvb : XLS_PALETTE.badges.uvb;
      row.getCell(12).value = g.mat.uvb !== null ? exactCop(g.mat.uvb, state.uvbValue) : "Al consumo";
      row.getCell(12).style = g.mat.uvb !== null ? p.copMuted : XLS_PALETTE.badges.uvb;

      row.getCell(13).value = g.totalUvb;
      row.getCell(13).style = p.uvb;
      row.getCell(14).value = exactCop(g.totalUvb, state.uvbValue);
      row.getCell(14).style = p.cop;
    });

    // Sheet 2: Servicios Quirúrgicos Complementarios
    const wsComp = wb.addWorksheet("Complementarios Qx", {
      properties: { tabColor: { argb: "FF2B6777" } }
    });
    const compCols = [
      { header: "CÓDIGO SOAT", key: "cod", width: 16, headerAlign: "center" },
      { header: "CATEGORÍA", key: "cat", width: 32, headerAlign: "left" },
      { header: "DESCRIPCIÓN OFICIAL", key: "desc", width: 58, headerAlign: "left" },
      { header: "TARIFA UVB", key: "uvb", width: 16, headerAlign: "right" },
      { header: "VALOR EXACTO (COP)", key: "cop", width: 22, headerAlign: "right" }
    ];
    const cStart = setupExecutiveSheet(wsComp, {
      title: `SERVICIOS QUIRÚRGICOS COMPLEMENTARIOS — SOAT ${DATA_YEAR}`,
      subtitle: `Valor UVB Aplicado: ${fmtCOP(state.uvbValue)} COP   |   Derechos de Sala, Materiales y Honorarios Complementarios`,
      kpiText: `Total Servicios Complementarios: ${fmtInt(DATA.complementarios.length)}`,
      columns: compCols
    });
    DATA.complementarios.forEach((c, idx) => {
      const row = wsComp.getRow(cStart + idx);
      row.height = 19.5;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      row.getCell(1).value = c.cod;
      row.getCell(1).style = p.codeCenter;
      row.getCell(2).value = c.cat;
      row.getCell(2).style = p.textBold;
      row.getCell(3).value = c.desc;
      row.getCell(3).style = p.text;
      row.getCell(4).value = c.uvb;
      row.getCell(4).style = p.uvb;
      row.getCell(5).value = exactCop(c.uvb, state.uvbValue);
      row.getCell(5).style = p.cop;
    });

    await saveExcelWorkbook(wb, filename);
  };

  const exportTarifarioXLSX = async (records, filename) => {
    if (typeof ExcelJS === "undefined") return;
    showToast("Generando Tarifario Circular 047 en Excel (.xlsx)...");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Tarifario Circular 047", {
      properties: { tabColor: { argb: "FF2B6777" } }
    });

    const cols = [
      { header: "CÓDIGO SOAT", key: "cod", width: 16, headerAlign: "center" },
      { header: "SECCIÓN / CATEGORÍA", key: "sec", width: 44, headerAlign: "left" },
      { header: "DESCRIPCIÓN OFICIAL CIRCULAR 047", key: "desc", width: 62, headerAlign: "left" },
      { header: "TARIFA UVB", key: "uvb", width: 16, headerAlign: "right" },
      { header: "VALOR EXACTO (COP)", key: "cop", width: 22, headerAlign: "right" }
    ];

    const startRow = setupExecutiveSheet(ws, {
      title: `TARIFARIO OFICIAL CIRCULAR EXTERNA 047 — VIGENCIA ${DATA_YEAR}`,
      subtitle: `Valor UVB Aplicado: ${fmtCOP(state.uvbValue)} COP   |   Códigos Exportados: ${fmtInt(records.length)}   |   Generado: ${nowStamp()}`,
      kpiText: `Sección filtrada: ${state.tarSec === "TODAS" ? "Todas las secciones" : state.tarSec}`,
      columns: cols
    });

    let sumUvb = 0;
    let sumCop = 0;
    records.forEach((t, idx) => {
      const row = ws.getRow(startRow + idx);
      row.height = 19.5;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      const hasTar = t.uvb !== null && t.uvb !== undefined;
      const copVal = hasTar ? exactCop(t.uvb, state.uvbValue) : null;
      if (hasTar) {
        sumUvb += t.uvb;
        sumCop += copVal;
      }

      row.getCell(1).value = t.cod;
      row.getCell(1).style = p.codeCenter;
      row.getCell(2).value = t.sec;
      row.getCell(2).style = p.muted;
      row.getCell(3).value = t.desc;
      row.getCell(3).style = p.textBold;
      row.getCell(4).value = hasTar ? t.uvb : "Sin tarifa";
      row.getCell(4).style = hasTar ? p.uvb : p.center;
      row.getCell(5).value = hasTar ? copVal : "Sin tarifa";
      row.getCell(5).style = hasTar ? p.cop : p.center;
    });

    if (records.length > 0) {
      const endRow = startRow + records.length - 1;
      const totRow = ws.getRow(endRow + 1);
      totRow.height = 24;
      for (let c = 1; c <= cols.length; c++) totRow.getCell(c).style = XLS_PALETTE.total.label;
      totRow.getCell(1).value = "TOTALES VISIBLES";
      totRow.getCell(2).value = { formula: `SUBTOTAL(103,A${startRow}:A${endRow})`, result: records.length };
      totRow.getCell(2).style = XLS_PALETTE.total.center;
      totRow.getCell(4).value = { formula: `SUBTOTAL(109,D${startRow}:D${endRow})`, result: Number(sumUvb.toFixed(2)) };
      totRow.getCell(4).style = XLS_PALETTE.total.uvb;
      totRow.getCell(5).value = { formula: `SUBTOTAL(109,E${startRow}:E${endRow})`, result: Number(sumCop.toFixed(2)) };
      totRow.getCell(5).style = XLS_PALETTE.total.cop;
    }

    await saveExcelWorkbook(wb, filename);
  };

  const exportCartXLSX = async (filename) => {
    if (typeof ExcelJS === "undefined") return;
    showToast("Generando Liquidación Exacta en Excel (.xlsx)...");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Liquidación Exacta", {
      properties: { tabColor: { argb: "FFD4A017" } }
    });

    const cols = [
      { header: "ÍTEM", key: "item", width: 9, headerAlign: "center" },
      { header: "CÓDIGO", key: "cod", width: 20, headerAlign: "center" },
      { header: "DESCRIPCIÓN DEL PROCEDIMIENTO / SERVICIO", key: "desc", width: 56, headerAlign: "left" },
      { header: "CANTIDAD", key: "qty", width: 12, headerAlign: "center" },
      { header: "UVB UNITARIO", key: "uvbU", width: 15, headerAlign: "right" },
      { header: "UVB TOTAL", key: "uvbT", width: 15, headerAlign: "right" },
      { header: "VALOR UVB (COP)", key: "valUvb", width: 18, headerAlign: "right" },
      { header: "SUBTOTAL EXACTO (COP)", key: "cop", width: 24, headerAlign: "right" }
    ];

    const totalQty = state.cart.reduce((s, c) => s + c.qty, 0);
    const startRow = setupExecutiveSheet(ws, {
      title: `LIQUIDACIÓN RÁPIDA EXACTA DE SERVICIOS DE SALUD — SOAT ${DATA_YEAR}`,
      subtitle: `Valor UVB Aplicado: ${fmtCOP(state.uvbValue)} COP   |   Líneas Liquidadas: ${fmtInt(state.cart.length)} (${fmtInt(totalQty)} unidades)   |   Generado: ${nowStamp()}`,
      kpiText: `Liquidación aritmética exacta sin redondeos · Fórmulas dinámicas activas en Excel`,
      columns: cols
    });

    let grandUvb = 0;
    let grandCop = 0;

    state.cart.forEach((c, idx) => {
      const rIdx = startRow + idx;
      const row = ws.getRow(rIdx);
      row.height = 20.5;
      const p = idx % 2 === 0 ? XLS_PALETTE.odd : XLS_PALETTE.even;
      const lineUvb = (Math.round(c.uvb * 100) * c.qty) / 100;
      const lineCop = exactCop(lineUvb, state.uvbValue);
      grandUvb += lineUvb;
      grandCop += lineCop;

      row.getCell(1).value = idx + 1;
      row.getCell(1).style = p.int;
      row.getCell(2).value = c.code;
      row.getCell(2).style = p.codeCenter;
      row.getCell(3).value = c.label;
      row.getCell(3).style = p.textBold;
      row.getCell(4).value = c.qty;
      row.getCell(4).style = p.int;
      row.getCell(5).value = c.uvb;
      row.getCell(5).style = p.uvb;
      row.getCell(6).value = { formula: `ROUND(D${rIdx}*E${rIdx},2)`, result: lineUvb };
      row.getCell(6).style = p.uvb;
      row.getCell(7).value = state.uvbValue;
      row.getCell(7).style = p.copMuted;
      row.getCell(8).value = { formula: `ROUND(F${rIdx}*G${rIdx},2)`, result: lineCop };
      row.getCell(8).style = p.cop;
    });

    const endRow = startRow + state.cart.length - 1;
    const totRow = ws.getRow(endRow + 1);
    totRow.height = 25;
    for (let c = 1; c <= cols.length; c++) totRow.getCell(c).style = XLS_PALETTE.total.label;
    totRow.getCell(2).value = "GRAN TOTAL LIQUIDACIÓN";
    totRow.getCell(4).value = { formula: `SUM(D${startRow}:D${endRow})`, result: totalQty };
    totRow.getCell(4).style = XLS_PALETTE.total.center;
    totRow.getCell(6).value = { formula: `SUM(F${startRow}:F${endRow})`, result: Number(grandUvb.toFixed(2)) };
    totRow.getCell(6).style = XLS_PALETTE.total.uvb;
    totRow.getCell(8).value = { formula: `SUM(H${startRow}:H${endRow})`, result: Number(grandCop.toFixed(2)) };
    totRow.getCell(8).style = XLS_PALETTE.total.cop;

    await saveExcelWorkbook(wb, filename);
  };

  // Boot
  document.addEventListener("DOMContentLoaded", () => {
    initYearDisplay();
    initDropdownOptions();
    bindEvents();
    renderStaticKpis();
    renderManualSoatKpis();
    updateDashboardFilters();
    renderQuickCups("890201");
    renderHomologadorTable();
    renderManualSoatTable();
    renderSurgicalSimulator();
    renderTarifarioTable();
    renderAuditExceptions();
    renderCart();
    renderCharts();
  });
})();
