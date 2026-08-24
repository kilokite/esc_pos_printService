import escpos from 'escpos';
import USB from 'escpos-usb-node20';
import type { USBAdapter } from 'escpos';
import type { AppConfig } from './config';
import { PrinterError, errorMessage } from './errors';
import { cleanupImages, prepareImages } from './image/loader';
import { renderReceipt } from './receipt/renderer';
import type { PrintJob } from './receipt/types';

escpos.USB = USB;

export interface ListedPrinter {
  vid: string;
  pid: string;
}

export function listPrinters(): ListedPrinter[] {
  return USB.findPrinter().map((device) => ({
    vid: '0x' + device.deviceDescriptor.idVendor.toString(16),
    pid: '0x' + device.deviceDescriptor.idProduct.toString(16),
  }));
}

export function formatUsbHint(err: unknown): string {
  const message = errorMessage(err);
  const errno = typeof err === 'object' && err && 'errno' in err ? (err as { errno?: number }).errno : undefined;
  if (errno === -3 || /LIBUSB_ERROR_ACCESS/i.test(message)) {
    return [
      'USB 访问被拒绝 (LIBUSB_ERROR_ACCESS)，请按下面步骤处理：',
      '1. 在 Windows「设置 → 打印机和扫描仪」中删除该打印机',
      '2. 用 Zadig (https://zadig.akeo.ie/) 为打印机安装 WinUSB / libusbK 驱动',
      '3. 以管理员身份运行本服务',
      '4. 若仍失败，先停止打印服务: Stop-Service Spooler',
    ].join('\n');
  }
  return message;
}

function openDevice(device: USBAdapter): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      device.open((err) => {
        if (err) reject(err);
        else resolve();
      });
    } catch (err) {
      reject(err);
    }
  });
}

function closePrinter(printer: InstanceType<typeof escpos.Printer>): Promise<void> {
  return new Promise((resolve, reject) => {
    printer.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

export async function executePrint(job: PrintJob, config: AppConfig): Promise<void> {
  const copies = job.copies ?? 1;
  const encoding = job.options?.encoding ?? config.printer.encoding;
  const width = job.options?.width ?? config.printer.width;
  const lineSpace = job.options?.lineSpace ?? 28;
  const listed = listPrinters();
  if (!listed.length) {
    throw new PrinterError('未检测到 USB 热敏打印机，请确认已连接并安装 WinUSB 驱动。');
  }

  const prepared = await prepareImages(job, config.image);
  let device: USBAdapter | null = null;

  try {
    try {
      device = config.printer.vid != null && config.printer.pid != null
        ? new USB(config.printer.vid, config.printer.pid)
        : new USB();
    } catch (err) {
      throw new PrinterError(formatUsbHint(err));
    }

    try {
      await openDevice(device);
    } catch (err) {
      throw new PrinterError(formatUsbHint(err));
    }

    const printer = new escpos.Printer(device, { encoding, width });

    for (let i = 0; i < copies; i++) {
      if (config.printer.hardwareInit) {
        printer.hardware('init');
      } else {
        printer.size(0, 0);
        printer.style('normal');
        printer.align('lt');
        printer.setReverseColors(false);
      }
      printer.lineSpace(lineSpace);
      await renderReceipt(printer, job, {
        imageMap: prepared,
        paperDots: config.printer.paperDots,
        width,
        defaultLineSpace: lineSpace,
        cutFeedDots: config.printer.cutFeedDots,
      });
    }

    await closePrinter(printer);
    device = null;
  } catch (err) {
    if (device) {
      try {
        device.close();
      } catch {
        // 忽略关闭失败
      }
    }
    if (err instanceof PrinterError) throw err;
    throw new PrinterError(formatUsbHint(err));
  } finally {
    await cleanupImages(prepared);
  }
}
