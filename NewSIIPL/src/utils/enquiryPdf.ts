export interface EnquiryPdfRow {
  id: string;
  customer: string;
  contact: string;
  email: string;
  message: string;
  status: string;
  date: string;
  property: string;
}

function pdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(value: string, limit = 82): string[] {
  const words = value
    .replace(/[^\x20-\x7E]/g, '?')
    .split(/\s+/)
    .filter(Boolean);
  const lines: string[] = [];
  let line = '';
  words.forEach(word => {
    if (line && `${line} ${word}`.length > limit) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  });
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export function createEnquiriesPdf(rows: EnquiryPdfRow[]): string {
  const lines = [
    'SANTHOSH INFINITY INFRA - CUSTOMER ENQUIRIES',
    `Generated: ${new Date().toLocaleString()}`,
    `Total records: ${rows.length}`,
    '',
    ...rows.flatMap(row => [
      ...wrapText(`#${row.id} | ${row.customer} | ${row.status} | ${row.date}`),
      ...wrapText(`Contact: ${row.contact} | ${row.email}`),
      ...wrapText(`Property: ${row.property || 'Not specified'}`),
      ...wrapText(`Message: ${row.message}`),
      '',
    ]),
  ];
  const pageLines: string[][] = [];
  for (let index = 0; index < lines.length; index += 44) {
    pageLines.push(lines.slice(index, index + 44));
  }
  if (!pageLines.length) pageLines.push([]);

  const objects: string[] = ['', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const pageObjectIds: number[] = [];
  pageLines.forEach((page, index) => {
    const pageObjectId = 4 + index * 2;
    const contentObjectId = pageObjectId + 1;
    pageObjectIds.push(pageObjectId);
    const content = [
      'BT',
      '/F1 10 Tf',
      '50 790 Td',
      ...page.map((line, lineIndex) => `${lineIndex === 0 ? '' : '0 -16 Td ' }(${pdfText(line)}) Tj`),
      'ET',
    ].join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectId} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    );
  });
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageObjectIds.length} >>`;

  let document = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(document.length);
    document += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = document.length;
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach(offset => {
    document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return document;
}
