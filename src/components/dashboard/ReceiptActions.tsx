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
import { TransactionReceipt } from "@/components/receipt/TransactionReceipt";

type ReceiptImage = { blob: Blob; dataUrl: string; width: number; height: number };

async function waitForImages(root: HTMLElement) {
  await Promise.all(
    Array.from(root.querySelectorAll("img")).map(async (image) => {
      if (image.complete && image.naturalWidth > 0) return;
      await new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      });
    }),
  );
}

async function captureReceipt(root: HTMLElement): Promise<ReceiptImage> {
  await waitForImages(root);
  const bounds = root.getBoundingClientRect();
  const width = Math.ceil(bounds.width);
  const height = Math.ceil(root.scrollHeight);
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("[data-receipt-exclude]").forEach((node) => node.remove());
  clone.style.width = `${width}px`;
  clone.style.maxWidth = `${width}px`;
  clone.style.margin = "0";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${height}px;">${new XMLSerializer().serializeToString(clone)}</div></foreignObject></svg>`;
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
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

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Could not export the receipt image")), "image/png");
    });
    const dataUrl = canvas.toDataURL("image/png");
    return { blob, dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function downloadPng(blob: Blob, reference: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `zealex-receipt-${reference}.png`;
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
  const captureRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);

  async function withReceiptImage(action: (image: ReceiptImage) => Promise<void> | void) {
    if (!captureRef.current) return;
    setWorking(true);
    try {
      await action(await captureReceipt(captureRef.current));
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
          <TransactionReceipt receipt={receipt} captureRef={captureRef} />
        </div>
        <div className="grid grid-cols-3 gap-2 pt-2">
          <Button size="sm" variant="outline" disabled={working} onClick={() => void withReceiptImage(({ blob }) => downloadPng(blob, receipt.reference))}>
            <Download className="mr-1.5 h-4 w-4" /> Image
          </Button>
          <Button size="sm" variant="outline" disabled={working} onClick={() => void withReceiptImage((image) => downloadReceiptPdf(image.dataUrl, receipt.reference, image.width, image.height))}>
            <FileText className="mr-1.5 h-4 w-4" /> PDF
          </Button>
          <Button size="sm" variant="gold" disabled={working} onClick={() => void withReceiptImage(async ({ blob }) => {
            const file = new File([blob], `zealex-receipt-${receipt.reference}.png`, { type: "image/png" });
            const shareData = { files: [file], title: "Zealex transaction receipt" };
            if (navigator.share && navigator.canShare?.(shareData)) {
              await navigator.share(shareData);
            } else {
              downloadPng(blob, receipt.reference);
            }
          })}>
            <Share2 className="mr-1.5 h-4 w-4" /> Share
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
