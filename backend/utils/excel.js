// Builds the downloadable Excel file (flat spreadsheet tables, not timetable grids).
const ExcelJS = require('exceljs');
const core = require('../../frontend/js/core');

const CLASSROOM_COLUMNS = [
  { header: 'S.No',       key: 'sno',       width: 7 },
  { header: 'Classroom',  key: 'classroom', width: 16 },
  { header: 'Room Type',  key: 'roomType',  width: 12 },
  { header: 'Day',        key: 'day',       width: 8 },
  { header: 'Time',       key: 'time',      width: 22 },
  { header: 'Section',    key: 'section',   width: 10 },
  { header: 'Subject',    key: 'subject',   width: 30 },
  { header: 'Class Type', key: 'classType', width: 12 },
  { header: 'Professor',  key: 'professor', width: 22 }
];

const PROFESSOR_COLUMNS = [
  { header: 'S.No',       key: 'sno',       width: 7 },
  { header: 'Professor',  key: 'professor', width: 22 },
  { header: 'Day',        key: 'day',       width: 8 },
  { header: 'Time',       key: 'time',      width: 22 },
  { header: 'Section',    key: 'section',   width: 10 },
  { header: 'Subject',    key: 'subject',   width: 30 },
  { header: 'Class Type', key: 'classType', width: 12 },
  { header: 'Classroom',  key: 'classroom', width: 16 }
];

function addSheet(wb, name, columns, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns;
  rows.forEach((r, i) => ws.addRow(Object.assign({ sno: i + 1 }, r)));

  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.alignment = { vertical: 'middle' };
  head.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF8F6E15' } };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
}

async function buildExcelBuffer(data) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Registrar's Desk";
  wb.created = new Date();
  addSheet(wb, 'Classroom List', CLASSROOM_COLUMNS, core.classroomRows(data));
  addSheet(wb, 'Professor List', PROFESSOR_COLUMNS, core.professorRows(data));
  return wb.xlsx.writeBuffer();
}

module.exports = { buildExcelBuffer };
