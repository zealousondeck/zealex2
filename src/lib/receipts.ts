import { jsPDF } from "jspdf";

export type ReceiptRow = { label: string; value: string };

export type ReceiptInput = {
  title: string;
  reference: string;
  status: string;
  createdAt: string | Date;
  transactionType?: string;
  asset?: string | null;
  amount?: number;
  currency?: string;
  quantity?: number | string | null;
  quantityLabel?: string;
  rate?: string;
  bankName?: string | null;
  accountNumber?: string | null;
  rows?: ReceiptRow[];
  stage?: string;
  note?: string | null;
};

export function downloadReceiptPdf(
  imageDataUrl: string,
  reference: string,
  widthPx: number,
  heightPx: number,
) {
  const width = (widthPx * 25.4) / 96;
  const height = (heightPx * 25.4) / 96;
  const doc = new jsPDF({ unit: "mm", format: [width, height], orientation: "portrait" });
  doc.addImage(imageDataUrl, "PNG", 0, 0, width, height);
  doc.save(`zealex-receipt-${reference}.pdf`);
}
