import XLSX from "xlsx";
const p = process.argv[2];
const wb = XLSX.readFile(p);
for (const name of wb.SheetNames) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" });
  console.log("SHEET:", name, "rows:", rows.length);
  console.log(JSON.stringify(rows[0]));
  for (let i = 1; i < Math.min(rows.length, 4); i++) console.log(JSON.stringify(rows[i]));
}
