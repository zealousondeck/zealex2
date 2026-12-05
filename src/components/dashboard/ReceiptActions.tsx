import { TransactionReceipt } from "@/components/TransactionReceipt";
// (or `import TransactionReceipt from ...` if it uses `export default`)
import { Download, FileText, Share2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { downloadReceiptPdf, type ReceiptInput } from "@/lib/receipts";
import {
  formatReceiptDate,
  formatReceiptNaira,
  getReceiptStatus,
} from "@/components/receipt/TransactionReceipt";

type ReceiptImage = {
  pngBlob: Blob;
  pngDataUrl: string;
  jpegBlob: Blob;
  width: number;
  height: number;
};

const receiptColors = {
  white: "#ffffff",
  background: "#F6F4EF",
  foreground: "#292722",
  muted: "#817d74",
  gold: "#D9A441",
  border: "#E8E4DC",
};

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]!);
}

function wrapText(value: string, maxCharacters: number) {
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxCharacters && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function buildReceiptSvg(receipt: ReceiptInput) {
  const width = 380;
  const status = getReceiptStatus(receipt.status);
  const transactionType = receipt.transactionType ?? receipt.title.replace(/\s*receipt$/i, "");
  const details = [
    { label: "Transaction type", value: transactionType },
    ...(receipt.asset ? [{ label: "Asset or service", value: receipt.asset }] : []),
    ...(receipt.quantity !== undefined && receipt.quantity !== null
      ? [{ label: receipt.quantityLabel ?? "Quantity", value: String(receipt.quantity) }]
      : []),
    ...(receipt.rate ? [{ label: "Rate used", value: receipt.rate }] : []),
    ...(receipt.currency ? [{ label: "Currency", value: receipt.currency }] : []),
    ...(receipt.bankName ? [{ label: "Bank", value: receipt.bankName }] : []),
    ...(receipt.accountNumber
      ? [{ label: "Account number", value: `•••• ${receipt.accountNumber.replace(/\D/g, "").slice(-4)}` }]
      : []),
    { label: "Status", value: status.label },
  ];

  const detailMarkup: string[] = [];
  let y = 410;
  for (const row of details) {
    const lines = wrapText(row.value, 25);
    const rowHeight = Math.max(42, lines.length * 15 + 20);
    detailMarkup.push(`<text x="26" y="${y + 17}" fill="${receiptColors.muted}" font-size="12">${escapeXml(row.label)}</text>`);
    detailMarkup.push(`<text x="354" y="${y + 17}" fill="${receiptColors.foreground}" font-size="12" font-weight="700" text-anchor="end">${lines.map((line, index) => `<tspan x="354" dy="${index === 0 ? 0 : 15}">${escapeXml(line)}</tspan>`).join("")}</text>`);
    detailMarkup.push(`<line x1="26" y1="${y + rowHeight}" x2="354" y2="${y + rowHeight}" stroke="${receiptColors.border}"/>`);
    y += rowHeight;
  }

  const refLines = wrapText(receipt.reference, 26);
  const refHeight = Math.max(46, refLines.length * 14 + 24);
  const footerTop = y + refHeight + 10;
  const height = footerTop + 88;
  const amount = formatReceiptNaira(receipt.amount);
  const amountFontSize = amount.length > 18 ? 25 : 31;
  const statusColor = status.color;
  const statusSoft = status.soft;
  const statusGlyph = status.label === "Pending"
    ? `<circle cx="190" cy="162" r="24" fill="none" stroke="${statusColor}" stroke-width="3"/><path d="M190 148v15l10 7" fill="none" stroke="${statusColor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
    : statusColor === "#23845F"
      ? `<path d="m176 162 10 10 19-21" fill="none" stroke="${statusColor}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<path d="m180 152 20 20m0-20-20 20" fill="none" stroke="${statusColor}" stroke-width="4" stroke-linecap="round"/>`;

  const referenceMarkup = `<text x="26" y="${y + 18}" fill="${receiptColors.muted}" font-size="12">Reference</text><text x="354" y="${y + 18}" fill="${receiptColors.foreground}" font-size="11" font-family="monospace" font-weight="700" text-anchor="end">${refLines.map((line, index) => `<tspan x="354" dy="${index === 0 ? 0 : 14}">${escapeXml(line)}</tspan>`).join("")}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs><pattern id="watermark" width="118" height="74" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)"><text x="7" y="43" fill="${receiptColors.gold}" fill-opacity="0.045" font-family="Arial, sans-serif" font-size="15" font-weight="700">Zealex</text></pattern></defs>
    <rect width="100%" height="100%" rx="24" fill="${receiptColors.white}"/>
    <rect x="0" y="0" width="100%" height="100%" rx="24" fill="url(#watermark)"/>
    <g transform="translate(144 25)"><circle cx="17" cy="17" r="16" fill="${receiptColors.gold}"/><circle cx="17" cy="17" r="13" fill="none" stroke="#8A5A15" stroke-width="1"/><path d="M10 11h14l-12 13h12" fill="none" stroke="#1A120A" stroke-width="3" stroke-linecap="square" stroke-linejoin="miter"/><text x="43" y="24" fill="${receiptColors.foreground}" font-family="Arial, sans-serif" font-size="22" font-weight="800">Zealex</text></g>
    <line x1="28" y1="81" x2="352" y2="81" stroke="${receiptColors.gold}" stroke-width="2"/>
    <circle cx="190" cy="162" r="31" fill="${statusSoft}"/>${statusGlyph}
    <text x="190" y="248" fill="${receiptColors.foreground}" font-family="Arial, sans-serif" font-size="18" font-weight="700" text-anchor="middle">${escapeXml(status.title)}</text>
    <text x="190" y="296" fill="${receiptColors.foreground}" font-family="Arial, sans-serif" font-size="${amountFontSize}" font-weight="800" text-anchor="middle">${escapeXml(amount)}</text>
    <text x="190" y="322" fill="${receiptColors.muted}" font-family="Arial, sans-serif" font-size="12" text-anchor="middle">${escapeXml(formatReceiptDate(receipt.createdAt))}</text>
    <circle cx="0" cy="370" r="12" fill="${receiptColors.background}"/><circle cx="380" cy="370" r="12" fill="${receiptColors.background}"/><line x1="22" y1="370" x2="358" y2="370" stroke="${receiptColors.border}" stroke-width="2" stroke-dasharray="2 5"/>
    ${detailMarkup.join("")}
    ${referenceMarkup}
    <line x1="0" y1="${footerTop}" x2="380" y2="${footerTop}" stroke="${receiptColors.border}"/>
    <text x="190" y="${footerTop + 29}" fill="${receiptColors.foreground}" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="middle">Thank you for trading with Zealex</text>
    <text x="190" y="${footerTop + 49}" fill="${receiptColors.muted}" font-family="Arial, sans-serif" font-size="11" text-anchor="middle">support@zealex.com</text>
    <text x="190" y="${footerTop + 68}" fill="${receiptColors.muted}" font-family="Arial, sans-serif" font-size="9" text-anchor="middle">Keep this receipt for your records.</text>
  </svg>`;
  return { svg, width, height };
}

async function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Could not export the receipt image")), type, quality);
  });
}

async function captureReceipt(receipt: ReceiptInput): Promise<ReceiptImage> {
  const { svg, width, height } = buildReceiptSvg(receipt);
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.src = svgUrl;
    await image.decode();

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the receipt image");
    context.scale(scale, scale);
    context.drawImage(image, 0, 0, width, height);
    const pngBlob = await canvasBlob(canvas, "image/png");
    const jpegBlob = await canvasBlob(canvas, "image/jpeg", 0.94);
    const pngDataUrl = canvas.toDataURL("image/png");
    return { pngBlob, pngDataUrl, jpegBlob, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function downloadImage(blob: Blob, reference: string, extension: "png" | "jpg") {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `zealex-receipt-${reference}.${extension}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ReceiptActions({
  receipt,
  size = "sm",
}: {
  receipt: ReceiptInput;
  size?: "sm" | "xs";
}) {
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);

  async function withReceiptImage(action: (image: ReceiptImage) => Promise<void> | void) {
    setWorking(true);
    try {
      await action(await captureReceipt(receipt));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create the receipt");
    } finally {
      setWorking(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className={size === "xs" ? "h-7 px-2 text-xs" : ""}>
          <FileText className="mr-1.5 h-3.5 w-3.5" />
          Receipt
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] max-w-[min(94vw,480px)] overflow-y-auto rounded-3xl border-border bg-background p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-center">Transaction receipt</DialogTitle>
        </DialogHeader>
        <div className="py-2">
          <TransactionReceipt receipt={receipt} />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-2">
          <Button size="sm" variant="outline" disabled={working} onClick={() => void withReceiptImage(({ pngBlob }) => downloadImage(pngBlob, receipt.reference, "png"))}>
            <Download className="mr-1.5 h-4 w-4" /> PNG
          </Button>
          <Button size="sm" variant="outline" disabled={working} onClick={() => void withReceiptImage(({ jpegBlob }) => downloadImage(jpegBlob, receipt.reference, "jpg"))}>
            <Download className="mr-1.5 h-4 w-4" /> JPEG
          </Button>
          <Button size="sm" variant="outline" disabled={working} onClick={() => void withReceiptImage((image) => downloadReceiptPdf(image.pngDataUrl, receipt.reference, image.width, image.height))}>
            <FileText className="mr-1.5 h-4 w-4" /> PDF
          </Button>
          <Button size="sm" variant="gold" disabled={working} onClick={() => void withReceiptImage(async ({ pngBlob }) => {
            const file = new File([pngBlob], `zealex-receipt-${receipt.reference}.png`, { type: "image/png" });
            const shareData = { files: [file], title: "Zealex transaction receipt" };
            if (navigator.share && navigator.canShare?.(shareData)) {
              await navigator.share(shareData);
            } else {
              downloadImage(blob, receipt.reference, "png");
            }
          })}>
            <Share2 className="mr-1.5 h-4 w-4" /> Share
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
