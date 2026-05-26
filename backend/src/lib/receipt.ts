import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface ReceiptData {
  receiptId: string;
  organizationName: string;
  tenantName: string;
  unitName: string;
  invoiceId: string;
  billingPeriod: string;
  totalAmount: number;
  paymentMethod: string;
  paidAt: string;
}

export async function generateReceiptPdf(data: ReceiptData): Promise<string> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const { width, height } = page.getSize();

  const draw = (text: string, x: number, y: number, size = 11, bold = false) => {
    page.drawText(text, { x, y, size, font: bold ? boldFont : font, color: rgb(0.1, 0.1, 0.1) });
  };

  const line = (y: number) => {
    page.drawLine({ start: { x: 50, y }, end: { x: width - 50, y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
  };

  // Header
  draw(data.organizationName, 50, height - 60, 18, true);
  draw('OFFICIAL RECEIPT', 50, height - 85, 13);
  line(height - 100);

  // Receipt details
  const rows: [string, string][] = [
    ['Receipt ID', data.receiptId],
    ['Invoice ID', data.invoiceId],
    ['Tenant', data.tenantName],
    ['Unit', data.unitName],
    ['Billing Period', data.billingPeriod],
    ['Payment Method', data.paymentMethod === 'bank_transfer' ? 'Bank Transfer' : 'Cash'],
    ['Date Paid', data.paidAt],
  ];

  let y = height - 130;
  for (const [label, value] of rows) {
    draw(label, 50, y, 10, true);
    draw(value, 200, y, 10);
    y -= 22;
  }

  line(y - 5);
  y -= 25;
  draw('TOTAL AMOUNT PAID', 50, y, 13, true);
  draw(`THB ${data.totalAmount.toFixed(2)}`, 200, y, 13, true);

  line(y - 15);
  y -= 40;
  draw('This receipt is computer-generated and is valid without a signature.', 50, y, 9);

  const uploadsDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

  const filename = `receipt-${crypto.randomBytes(8).toString('hex')}.pdf`;
  const filepath = path.join(uploadsDir, filename);
  const bytes = await doc.save();
  fs.writeFileSync(filepath, bytes);
  return `/uploads/${filename}`;
}
