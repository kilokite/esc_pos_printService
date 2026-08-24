declare module 'escpos' {
  import { EventEmitter } from 'events';

  export interface PrinterOptions {
    encoding?: string;
    width?: number;
  }

  export interface BarcodeOptions {
    width?: number;
    height?: number;
    position?: string;
    font?: string;
    includeParity?: boolean;
  }

  export interface QrImageOptions {
    type?: string;
    mode?: string;
    ec_level?: string;
    size?: number;
    margin?: number;
  }

  export interface TableCustomCell {
    text: string | number;
    align?: string;
    width?: number;
    cols?: number;
    style?: string;
    originalText?: string;
  }

  export interface USBAdapter {
    open(callback: (err?: Error | null) => void): void;
    close(callback?: (err?: Error | null) => void, options?: unknown): void;
    write(data: Buffer, callback?: (err?: Error | null) => void): void;
  }

  export class Image {
    pixels: {
      data: Uint8Array | number[];
      shape: [number, number, number];
    };
    data: number[];
    scaledFrom?: { width: number; height: number };
    scaledTo?: { width: number; height: number };
    constructor(pixels: unknown);
    static load(
      url: string,
      type: string | ((err: Error | null, image: Image) => void),
      callback?: (err: Error | null, image: Image) => void,
    ): void;
    readonly size: { width: number; height: number; colors: number };
    toBitmap(density?: number): { data: Buffer[]; density: number };
    toRaster(): { data: number[]; width: number; height: number };
  }

  export class Printer extends EventEmitter {
    adapter: USBAdapter;
    options: PrinterOptions;
    encoding: string;
    width: number;
    constructor(adapter: USBAdapter, options?: PrinterOptions);
    model(model: string | null): Printer;
    setCharacterCodeTable(codeTable: number): Printer;
    marginBottom(size: number): Printer;
    marginLeft(size: number): Printer;
    marginRight(size: number): Printer;
    print(content: string | Buffer): Printer;
    println(content: string): Printer;
    newLine(): Printer;
    text(content: string, encoding?: string): Printer;
    drawLine(): Printer;
    table(data: string[], encoding?: string): Printer;
    tableCustom(data: TableCustomCell[], options?: { size?: number[]; encoding?: string }): Printer;
    pureText(content: string, encoding?: string): Printer;
    encode(encoding: string): Printer;
    feed(n?: number): Printer;
    control(ctrl: string): Printer;
    align(align: string): Printer;
    font(family: string): Printer;
    style(type: string): Printer;
    size(width: number, height: number): Printer;
    spacing(n?: number | null): Printer;
    lineSpace(n?: number | null): Printer;
    hardware(hw: string): Printer;
    barcode(code: string, type: string, options?: BarcodeOptions): Printer;
    qrcode(code: string, version?: number, level?: string, size?: number): Printer;
    qrimage(
      content: string,
      options?: QrImageOptions | ((err: Error | null, printer?: Printer) => void),
      callback?: (err: Error | null, printer?: Printer) => void,
    ): Printer;
    image(image: Image, density?: string): Promise<Printer>;
    raster(image: Image, mode?: string): Printer;
    cashdraw(pin?: number): Printer;
    beep(n: number, t: number): Printer;
    flush(callback?: (err?: Error | null) => void): Printer;
    cut(part?: boolean | number, feed?: number): Printer;
    close(callback?: (err?: Error | null) => void, options?: unknown): Printer;
    color(color: number): Printer;
    setReverseColors(bool: boolean): Printer;
    raw(data: Buffer | string): Printer;
  }

  interface USBConstructor {
    new (vid?: number | UsbDeviceLike, pid?: number): USBAdapter & EventEmitter;
    findPrinter(): UsbDeviceLike[];
  }

  export interface UsbDeviceLike {
    deviceDescriptor: {
      idVendor: number;
      idProduct: number;
    };
  }

  interface EscposFunction {
    (adapter: USBAdapter, options?: PrinterOptions): Printer;
    new (adapter: USBAdapter, options?: PrinterOptions): Printer;
    Printer: typeof Printer;
    Image: typeof Image;
    USB?: USBConstructor;
  }

  const escpos: EscposFunction;
  export = escpos;
}

declare module 'escpos/image' {
  import { Image } from 'escpos';
  const EscposImage: typeof Image;
  export = EscposImage;
}

declare module 'escpos-usb-node20' {
  import { EventEmitter } from 'events';
  import { USBAdapter, UsbDeviceLike } from 'escpos';

  class USB extends EventEmitter implements USBAdapter {
    constructor(vid?: number | UsbDeviceLike, pid?: number);
    device: UsbDeviceLike | null;
    static findPrinter(): UsbDeviceLike[];
    static getDevice(vid?: number, pid?: number): Promise<USB>;
    open(callback: (err?: Error | null) => void): void;
    close(callback?: (err?: Error | null) => void, options?: unknown): void;
    write(data: Buffer, callback?: (err?: Error | null) => void): void;
  }

  export = USB;
}

declare module 'get-pixels' {
  interface NdPixels {
    data: Uint8Array | number[];
    shape: [number, number, number];
  }

  function getPixels(
    url: string | Buffer,
    callback: (err: Error | null, pixels: NdPixels) => void,
  ): void;
  function getPixels(
    url: string | Buffer,
    type: string,
    callback: (err: Error | null, pixels: NdPixels) => void,
  ): void;

  export = getPixels;
}
