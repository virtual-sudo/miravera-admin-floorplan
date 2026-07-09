import * as XLSX from 'xlsx';
import { Bay } from '../types';
import { formatBlockLotLabel } from './blockLot';

export function exportBaysToExcel(bays: Bay[]) {
  const normalizedData = bays.map((bay, index) => ({
    'Sequence ID': index + 1,
    'System ID': bay.id,
    'Floor Plan Level': bay.floor ?? 'Main',
    'Block Number': bay.blockNumber ?? '',
    'Lot Number': bay.lotNumber ?? '',
    'Block / Lot': formatBlockLotLabel(bay.blockNumber, bay.lotNumber),
    'Lot Name': bay.name,
    'Total Area (SQM)': bay.areaSqM,
    'Status': bay.status === 'sold' ? 'SOLD' : 'AVAILABLE',
    'Last Sync': new Date().toISOString(),
  }));

  const totalBays = bays.length;
  const soldBays = bays.filter(b => b.status === 'sold').length;
  const availableBays = bays.filter(b => b.status === 'available').length;
  const totalAreaSqM = bays.reduce((acc, curr) => acc + curr.areaSqM, 0);

  const summaryData = [
    { Metric: 'Total Lots', Value: totalBays, Notes: 'Full estate index' },
    { Metric: 'Sold Lots', Value: soldBays, Notes: 'Sold status' },
    { Metric: 'Available Lots', Value: availableBays, Notes: 'Open for sale' },
    { Metric: 'Total Area (SQM)', Value: totalAreaSqM, Notes: 'Sum of all lots' },
    {
      Metric: 'Sold Rate (%)',
      Value: totalBays ? `${Math.round((soldBays / totalBays) * 100)}%` : '0%',
      Notes: 'Sold / total',
    },
  ];

  const workSheetSummary = XLSX.utils.json_to_sheet(summaryData);
  const workSheetBays = XLSX.utils.json_to_sheet(normalizedData);
  const workBook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workBook, workSheetSummary, 'Estate Summary');
  XLSX.utils.book_append_sheet(workBook, workSheetBays, 'Lot Inventory');

  const fitColumns = (sheet: XLSX.WorkSheet) => {
    const range = XLSX.utils.decode_range(sheet['!ref'] || '');
    const cols = [];
    for (let C = range.s.c; C <= range.e.c; ++C) {
      let maxLen = 12;
      for (let R = range.s.r; R <= range.e.r; ++R) {
        const cell = sheet[XLSX.utils.encode_cell({ r: R, c: C })];
        if (cell && cell.v) {
          const valStr = cell.v.toString();
          if (valStr.length > maxLen) maxLen = valStr.length;
        }
      }
      cols.push({ wch: maxLen + 2 });
    }
    sheet['!cols'] = cols;
  };

  fitColumns(workSheetSummary);
  fitColumns(workSheetBays);

  const filename = `Miravera_Lot_Inventory_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(workBook, filename);
}
