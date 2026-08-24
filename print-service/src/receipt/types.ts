export type Align = 'lt' | 'ct' | 'rt';
export type FontFamily = 'a' | 'b' | 'c';
export type TextStyle =
  | 'normal'
  | 'b'
  | 'i'
  | 'u'
  | 'u2'
  | 'bi'
  | 'bu'
  | 'bu2'
  | 'biu'
  | 'biu2'
  | 'iu'
  | 'iu2';
export type HardwareAction = 'init' | 'select' | 'reset';
export type ControlCode = 'lf' | 'glf' | 'ff' | 'cr' | 'ht' | 'vt';
export type QrMode = 'raster' | 'native';
export type QrLevel = 'l' | 'm' | 'q' | 'h';
export type RasterMode = 'normal' | 'dw' | 'dh' | 'dwdh';
export type BarcodePosition = 'off' | 'abv' | 'blw' | 'bth';

export type SizeValue = number | [number, number];

export interface TextStyleFields {
  align?: Align;
  font?: FontFamily;
  style?: TextStyle;
  size?: SizeValue;
  lineSpace?: number | null;
}

export interface InitCommand {
  op: 'init';
}

export interface TextCommand extends TextStyleFields {
  op: 'text';
  text: string;
}

export interface PureTextCommand extends TextStyleFields {
  op: 'pureText';
  text: string;
}

export interface FeedCommand {
  op: 'feed';
  n?: number;
}

export interface NewLineCommand {
  op: 'newLine';
}

export interface FontCommand {
  op: 'font';
  value: FontFamily;
}

export interface StyleCommand {
  op: 'style';
  value: TextStyle;
}

export interface SizeCommand {
  op: 'size';
  value?: SizeValue;
  width?: number;
  height?: number;
}

export interface AlignCommand {
  op: 'align';
  value: Align;
}

export interface LineSpaceCommand {
  op: 'lineSpace';
  value?: number | null;
}

export interface SpacingCommand {
  op: 'spacing';
  value?: number | null;
}

export interface EncodeCommand {
  op: 'encode';
  value: string;
}

export interface ReverseCommand {
  op: 'reverse';
  on: boolean;
}

export interface ColorCommand {
  op: 'color';
  value: 0 | 1;
}

export interface MarginCommand {
  op: 'margin';
  left?: number;
  right?: number;
  bottom?: number;
}

export interface HardwareCommand {
  op: 'hardware';
  action: HardwareAction;
}

export interface ControlCommand {
  op: 'control';
  value: ControlCode;
}

export interface LineCommand {
  op: 'line';
  char?: string;
}

export interface TableCommand {
  op: 'table';
  cells: string[];
}

export interface TableCustomColumn {
  text: string;
  align?: Align | 'left' | 'center' | 'right';
  width?: number;
  cols?: number;
  style?: TextStyle;
}

export interface TableCustomCommand {
  op: 'tableCustom';
  columns: TableCustomColumn[];
  size?: [number, number];
}

export interface ImageCommand {
  op: 'image';
  src: string;
  dither?: boolean;
  threshold?: number;
  maxWidth?: number;
  maxHeight?: number;
  aspectFix?: number;
  align?: Align;
  rasterMode?: RasterMode;
}

export interface QrCommand {
  op: 'qr';
  data: string;
  mode?: QrMode;
  align?: Align;
  version?: number;
  level?: QrLevel;
  size?: number;
  type?: string;
  qrMode?: RasterMode;
}

export interface BarcodeCommand {
  op: 'barcode';
  data: string;
  type: string;
  width?: number;
  height?: number;
  position?: BarcodePosition;
  font?: FontFamily;
  includeParity?: boolean;
  align?: Align;
}

export interface Pdf417Command {
  op: 'pdf417';
  data: string;
  columns?: number;
  rows?: number;
  width?: number;
  height?: number;
  ecLevel?: number;
  truncated?: boolean;
  align?: Align;
}

export interface CutCommand {
  op: 'cut';
  partial?: boolean;
  feed?: number;
}

export interface BeepCommand {
  op: 'beep';
  n: number;
  t: number;
}

export interface CashdrawCommand {
  op: 'cashdraw';
  pin?: number;
}

export interface RawCommand {
  op: 'raw';
  hex?: string;
  base64?: string;
}

export interface WrapCommand extends TextStyleFields {
  op: 'wrap';
  text: string;
  indent?: string;
}

export interface FieldCommand extends TextStyleFields {
  op: 'field';
  label: string;
  value: string;
  labelCols?: number;
}

export type PrintCommand =
  | InitCommand
  | TextCommand
  | PureTextCommand
  | FeedCommand
  | NewLineCommand
  | FontCommand
  | StyleCommand
  | SizeCommand
  | AlignCommand
  | LineSpaceCommand
  | SpacingCommand
  | EncodeCommand
  | ReverseCommand
  | ColorCommand
  | MarginCommand
  | HardwareCommand
  | ControlCommand
  | LineCommand
  | TableCommand
  | TableCustomCommand
  | ImageCommand
  | QrCommand
  | BarcodeCommand
  | Pdf417Command
  | CutCommand
  | BeepCommand
  | CashdrawCommand
  | RawCommand
  | WrapCommand
  | FieldCommand;

export interface PrintJobOptions {
  encoding?: string;
  width?: number;
  lineSpace?: number;
}

export interface PrintJob {
  id?: string;
  copies?: number;
  options?: PrintJobOptions;
  commands: PrintCommand[];
}

export const PRINT_OPS = [
  'init',
  'text',
  'pureText',
  'feed',
  'newLine',
  'font',
  'style',
  'size',
  'align',
  'lineSpace',
  'spacing',
  'encode',
  'reverse',
  'color',
  'margin',
  'hardware',
  'control',
  'line',
  'table',
  'tableCustom',
  'image',
  'qr',
  'barcode',
  'pdf417',
  'cut',
  'beep',
  'cashdraw',
  'raw',
  'wrap',
  'field',
] as const;

export type PrintOp = (typeof PRINT_OPS)[number];
