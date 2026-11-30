const WIDTH = 612;
const LEFT = 36;
const CONTENT = WIDTH - LEFT * 2;
const BOTTOM = 54;
const FONT_SIZE = 9;
const LEADING = 13;
const CELL_PADDING = 5;
const HEADER_SIZE = 7.5;

const ink = "0.10 0.17 0.22";
const muted = "0.28 0.35 0.40";
const green = "0.07 0.25 0.22";
const pale = "0.95 0.97 0.97";
const white = "1 1 1";

function printable(value) {
  if (value === null || value === undefined || String(value).trim() === "") return "-";
  const text = String(value).replace(/\s+/gu, " ").trim();
  return /[^\x20-\x7e]/.test(text) ? "Unsupported text" : text;
}

function textWidth(text, size) {
  // Conservative Helvetica widths. Extra width for capitals and wide letters
  // keeps even bold headers inside their columns.
  return [...text].reduce((width, letter) => width + (
    /[MW@%&]/.test(letter) ? 1.05 : /[ ilI.,:!|'()]/.test(letter) ? 0.38 :
      /[A-Zmw]/.test(letter) ? 0.81 : /[0-9]/.test(letter) ? 0.56 : 0.64
  ), 0) * size;
}

function wrap(value, width, size = FONT_SIZE) {
  const lines = [];
  let line = "";
  for (let word of printable(value).split(" ")) {
    if (textWidth(word, size) > width) {
      let end = word.length;
      while (end && textWidth(word.slice(0, end) + "...", size) > width) end -= 1;
      word = word.slice(0, end) + "...";
    }
    const next = line ? line + " " + word : word;
    if (line && textWidth(next, size) > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  return [...lines, line];
}

const rectangle = (x, y, width, height, color) => color + " rg " + [x, y, width, height].join(" ") + " re f";
function text(x, y, value, size = FONT_SIZE, color = ink, bold = false) {
  const escaped = String(value).replace(/([\\()])/g, "\\$1");
  return color + " rg BT /" + (bold ? "F2" : "F1") + " " + size + " Tf 1 0 0 1 " +
    x + " " + y + " Tm (" + escaped + ") Tj ET";
}

function layoutAdminReport({ title, subtitle, metrics, notes = [], sections, demo = false }) {
  const pages = [];
  let page;
  let top;
  function newPage() {
    page = [
      rectangle(0, 752, WIDTH, 90, green),
      text(LEFT, 816, "UTAS MUSCAT / STUDENT SUPPORT", 9, white, true),
      text(LEFT, 785, title, 24, white, true),
      text(LEFT, 766, subtitle, 10, white),
    ];
    pages.push(page);
    top = 732;
    if (demo) {
      page.push(rectangle(LEFT, top - 26, CONTENT, 26, "1 0.94 0.82"),
        text(LEFT + 9, top - 17, "DEMO / UNVERIFIED DATA - NOT OFFICIAL ACADEMIC RECORDS", 9, "0.42 0.24 0.04", true));
      top -= 40;
    }
  }

  function paragraph(value, bold = false) {
    const lines = wrap(value, CONTENT);
    if (top - lines.length * LEADING < BOTTOM) newPage();
    for (const line of lines) {
      page.push(text(LEFT, top - 10, line, FONT_SIZE, bold ? ink : muted, bold));
      top -= LEADING;
    }
    top -= 5;
  }

  function tableRow(cells, columns, color, foreground, bold = false) {
    let x = LEFT;
    const fontSize = bold ? HEADER_SIZE : FONT_SIZE;
    const height = Math.max(...cells.map(lines => lines.length)) * LEADING + 9;
    page.push(rectangle(LEFT, top - height, CONTENT, height, color));
    cells.forEach((lines, index) => {
      const column = columns[index];
      lines.forEach((line, row) => {
        const left = column.numeric ? x + column.width - CELL_PADDING - textWidth(line, fontSize) : x + CELL_PADDING;
        page.push(text(left, top - 14 - row * LEADING, line, fontSize, foreground, bold));
      });
      x += column.width;
    });
    top -= height;
  }

  newPage();
  metrics.forEach(metric => paragraph(metric, true));
  notes.forEach(note => paragraph(note));
  top -= 8;
  for (const { heading, columns, rows } of sections) {
    const cellsFor = (row, size) => columns.map((column, index) => {
      const lines = wrap(row[index], column.width - 2 * CELL_PADDING, size);
      return lines.length > 40 ? [...lines.slice(0, 39), "..."] : lines;
    });
    const headers = cellsFor(columns.map(column => column.label), HEADER_SIZE);
    const heightOf = cells => Math.max(...cells.map(lines => lines.length)) * LEADING + 9;
    const header = () => {
      paragraph(heading, true);
      tableRow(headers, columns, green, white, true);
    };
    if (top - 18 - heightOf(headers) - (rows.length ? heightOf(cellsFor(rows[0])) : 0) < BOTTOM) newPage();
    header();
    rows.forEach((row, index) => {
      const cells = cellsFor(row);
      if (top - heightOf(cells) < BOTTOM) {
        newPage();
        header();
      }
      tableRow(cells, columns, index % 2 ? white : pale, ink);
    });
    top -= 16;
  }

  return pages.map((commands, index) => [
    ...commands,
    rectangle(LEFT, 43, CONTENT, 0.5, muted),
    text(LEFT, 29, "Student Support / Administrative Reports", 8, muted),
    text(487, 29, "Page " + (index + 1) + " of " + pages.length, 8, muted),
  ].join("\n"));
}

module.exports = { layoutAdminReport };
