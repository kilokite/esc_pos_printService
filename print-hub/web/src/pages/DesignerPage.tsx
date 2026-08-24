import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { sendPrint } from '@/lib/api';
import { cn } from '@/lib/utils';
import {
  OP_LABELS,
  commandHint,
  defaultJob,
  emptyCommand,
  fitPrintSize,
  paperDotsFor,
  previewItems,
  type Align,
  type Command,
  type PreviewItem,
  type PrintJob,
  type TextStyle,
} from '@/lib/receipt';

const OPS = Object.keys(OP_LABELS) as Command['op'][];
type MobilePane = 'edit' | 'preview' | 'json';

export function DesignerPage() {
  const [job, setJob] = useState<PrintJob>(defaultJob);
  const [selected, setSelected] = useState(0);
  const [addOp, setAddOp] = useState<Command['op']>('text');
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [showJson, setShowJson] = useState(true);
  const [mobilePane, setMobilePane] = useState<MobilePane>('edit');
  const [desktop, setDesktop] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const preview = useMemo(() => previewItems(job), [job]);
  const current = job.commands[selected];
  const paperWidth = job.options?.width ?? 48;
  const sideOpen = showPreview || showJson;

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const apply = () => setDesktop(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  function updateCommand(index: number, next: Command) {
    setJob((prev) => ({
      ...prev,
      commands: prev.commands.map((cmd, i) => (i === index ? next : cmd)),
    }));
  }

  function addCommand() {
    setJob((prev) => ({ ...prev, commands: [...prev.commands, emptyCommand(addOp)] }));
    setSelected(job.commands.length);
    setMobilePane('edit');
  }

  function removeCommand(index: number) {
    setJob((prev) => ({ ...prev, commands: prev.commands.filter((_, i) => i !== index) }));
    setSelected((cur) => Math.max(0, Math.min(cur, job.commands.length - 2)));
  }

  function moveCommand(index: number, dir: -1 | 1) {
    reorderCommand(index, index + dir);
  }

  function reorderCommand(from: number, to: number) {
    if (from === to || to < 0 || to >= job.commands.length) return;
    setJob((prev) => {
      const commands = [...prev.commands];
      const [item] = commands.splice(from, 1);
      commands.splice(to, 0, item);
      return { ...prev, commands };
    });
    setSelected(to);
  }

  function onCommandDragStart(index: number, event: DragEvent<HTMLDivElement>) {
    if (!desktop) return;
    setDragFrom(index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  }

  function onCommandDragOver(index: number, event: DragEvent<HTMLDivElement>) {
    if (!desktop || dragFrom === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dragOver !== index) setDragOver(index);
  }

  function onCommandDrop(index: number, event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (dragFrom !== null) reorderCommand(dragFrom, index);
    setDragFrom(null);
    setDragOver(null);
  }

  async function submit() {
    setSending(true);
    setMessage('');
    try {
      const result = await sendPrint(job, token.trim() || undefined);
      setMessage(result.ok ? `已发送 ${result.id ?? ''}` : (result.error || '发送失败'));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-end sm:justify-between sm:p-4">
        <div className="grid grid-cols-3 gap-2 sm:w-[320px]">
          <CompactField label="份数">
            <Input
              type="number"
              min={1}
              max={20}
              value={job.copies ?? 1}
              onChange={(e) => setJob({ ...job, copies: Number(e.target.value) || 1 })}
            />
          </CompactField>
          <CompactField label="纸宽">
            <Input
              type="number"
              value={job.options?.width ?? 48}
              onChange={(e) => setJob({
                ...job,
                options: { ...job.options, width: Number(e.target.value) || 48 },
              })}
            />
          </CompactField>
          <CompactField label="行距">
            <Input
              type="number"
              value={job.options?.lineSpace ?? 28}
              onChange={(e) => setJob({
                ...job,
                options: { ...job.options, lineSpace: Number(e.target.value) || 28 },
              })}
            />
          </CompactField>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-md sm:items-end">
          <Input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="管理 token，留空走公开接口"
            className="sm:max-w-xs"
          />
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button className="h-10 flex-1 sm:flex-none" onClick={() => void submit()} disabled={sending || !job.commands.length}>
              {sending ? '发送中…' : '发送打印'}
            </Button>
            <div className="hidden gap-1 lg:flex">
              <Button size="sm" variant={showPreview ? 'default' : 'outline'} onClick={() => setShowPreview((v) => !v)}>
                预览
              </Button>
              <Button size="sm" variant={showJson ? 'default' : 'outline'} onClick={() => setShowJson((v) => !v)}>
                JSON
              </Button>
            </div>
          </div>
          {message ? <p className="text-xs text-muted-foreground sm:text-right">{message}</p> : null}
        </div>
      </div>

      <div className="border-b p-2 lg:hidden">
        <Tabs value={mobilePane} onValueChange={(v) => setMobilePane(v as MobilePane)}>
          <TabsList className="grid h-10 w-full grid-cols-3">
            <TabsTrigger value="edit">编辑</TabsTrigger>
            <TabsTrigger value="preview">预览</TabsTrigger>
            <TabsTrigger value="json">JSON</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex flex-col lg:flex-row">
        <aside
          className={cn(
            'border-b lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r',
            mobilePane !== 'edit' && 'hidden lg:block',
          )}
        >
          <div className="flex gap-2 p-3">
            <Select value={addOp} onValueChange={(v) => setAddOp(v as Command['op'])}>
              <SelectTrigger className="h-10 w-full min-w-0 flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {OPS.map((op) => (
                  <SelectItem key={op} value={op}>{OP_LABELS[op]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button className="h-10 shrink-0" onClick={addCommand}>
              <Plus />
              添加
            </Button>
          </div>
          <div className="flex gap-2 overflow-x-auto px-3 pb-3 lg:max-h-[min(68vh,720px)] lg:flex-col lg:overflow-y-auto [scrollbar-width:none]">
            {job.commands.map((cmd, i) => (
              <div
                key={`${cmd.op}-${i}`}
                role="button"
                tabIndex={0}
                draggable={desktop}
                onClick={() => {
                  setSelected(i);
                  setMobilePane('edit');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelected(i);
                    setMobilePane('edit');
                  }
                }}
                onDragStart={(e) => onCommandDragStart(i, e)}
                onDragOver={(e) => onCommandDragOver(i, e)}
                onDrop={(e) => onCommandDrop(i, e)}
                onDragEnd={() => {
                  setDragFrom(null);
                  setDragOver(null);
                }}
                className={cn(
                  'min-w-[9.5rem] shrink-0 rounded-xl border px-3 py-2 text-left transition-colors lg:min-w-0 lg:w-full',
                  desktop && 'lg:cursor-grab lg:active:cursor-grabbing',
                  i === selected ? 'border-foreground/20 bg-accent' : 'hover:bg-muted',
                  dragFrom === i && 'opacity-40',
                  dragOver === i && dragFrom !== i && 'border-foreground',
                )}
              >
                <div className="flex items-center gap-2">
                  {desktop ? <GripVertical className="hidden size-3.5 shrink-0 text-muted-foreground lg:block" /> : null}
                  <span className="text-xs text-muted-foreground">{i + 1}</span>
                  <span className="ml-auto text-xs font-medium">{OP_LABELS[cmd.op]}</span>
                </div>
                <p className="mt-1 truncate text-sm lg:pl-5">{commandHint(cmd)}</p>
              </div>
            ))}
          </div>
        </aside>

        <section
          className={cn(
            'min-w-0 flex-1 p-4',
            mobilePane !== 'edit' && 'hidden lg:block',
          )}
        >
          {current ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-muted-foreground">第 {selected + 1} 条</p>
                  <h2 className="text-base font-semibold">{OP_LABELS[current.op]}</h2>
                </div>
                <div className="flex gap-1">
                  <Button size="icon" variant="outline" onClick={() => moveCommand(selected, -1)} disabled={selected === 0}>
                    <ArrowUp />
                  </Button>
                  <Button size="icon" variant="outline" onClick={() => moveCommand(selected, 1)} disabled={selected >= job.commands.length - 1}>
                    <ArrowDown />
                  </Button>
                  <Button size="icon" variant="destructive" onClick={() => removeCommand(selected)}>
                    <Trash2 />
                  </Button>
                </div>
              </div>
              <CommandEditor command={current} onChange={(next) => updateCommand(selected, next)} />
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">先添加一条指令</p>
          )}
        </section>

        <aside
          className={cn(
            'flex min-w-0 flex-col bg-neutral-100 lg:w-fit lg:shrink-0 lg:border-l',
            mobilePane !== 'preview' && mobilePane !== 'json' && 'hidden',
            'lg:flex',
            !sideOpen && 'lg:hidden',
          )}
        >
          <div className={cn(mobilePane !== 'preview' && 'hidden', 'lg:block', !showPreview && 'lg:hidden')}>
            <PaneTitle>预览</PaneTitle>
            <div className="p-4">
              <ReceiptPaper items={preview} paperWidth={paperWidth} />
            </div>
          </div>
          <div className={cn(mobilePane !== 'json' && 'hidden', 'lg:block', !showJson && 'lg:hidden')}>
            <PaneTitle>JSON</PaneTitle>
            <div className="p-4">
              <pre
                className="max-h-[70dvh] w-full overflow-auto whitespace-pre-wrap break-all rounded-xl bg-white p-3 font-mono text-xs leading-5 text-neutral-900 shadow-sm lg:max-h-80 [scrollbar-width:none]"
                style={{ maxWidth: `${paperWidth}ch` }}
              >
                {JSON.stringify(job, null, 2)}
              </pre>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function PaneTitle({ children }: { children: ReactNode }) {
  return (
    <div className="hidden border-b bg-neutral-100 px-4 py-2 text-xs font-medium text-neutral-500 lg:block">
      {children}
    </div>
  );
}

function CompactField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function measureReceiptCell(font: string): number {
  const probe = document.createElement('span');
  probe.style.cssText = `position:absolute;left:-9999px;white-space:pre;font:${font}`;
  document.body.appendChild(probe);
  probe.textContent = '0'.repeat(48);
  const zero = probe.getBoundingClientRect().width / 48;
  probe.textContent = '中'.repeat(24);
  const cjk = probe.getBoundingClientRect().width / 24;
  probe.remove();
  return Math.max(zero, cjk / 2);
}

function ReceiptPaper({ items, paperWidth }: { items: PreviewItem[]; paperWidth: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({ scale: 1, height: 0, width: 0 });
  const paperDots = paperDotsFor(paperWidth);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const card = cardRef.current;
    const text = textRef.current;
    if (!box || !card || !text) return;
    const update = () => {
      const width = Math.ceil(measureReceiptCell(getComputedStyle(text).font) * paperWidth);
      text.style.width = `${width}px`;
      const scale = Math.min(1, box.clientWidth / Math.max(card.offsetWidth, 1));
      setMetrics({ scale, height: card.offsetHeight * scale, width });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    observer.observe(card);
    return () => observer.disconnect();
  }, [items, paperWidth]);

  return (
    <div ref={boxRef} className="overflow-hidden" style={{ height: metrics.height || undefined }}>
      <div
        ref={cardRef}
        className="mx-auto origin-top w-fit bg-white px-3 py-4 shadow-sm"
        style={{ transform: `scale(${metrics.scale})` }}
      >
        <div
          ref={textRef}
          className="receipt-mono overflow-hidden text-xs leading-5 text-neutral-900"
          style={{ width: metrics.width || undefined }}
        >
          {items.length ? items.map((item, i) => (
            item.kind === 'line' ? (
              <div key={i} className="whitespace-pre">{item.text || ' '}</div>
            ) : (
              <ReceiptImage
                key={i}
                src={item.src}
                align={item.align}
                maxWidth={item.maxWidth}
                maxHeight={item.maxHeight}
                paperWidthPx={metrics.width}
                paperDots={paperDots}
              />
            )
          )) : <div>（空）</div>}
        </div>
      </div>
    </div>
  );
}

function ReceiptImage({
  src,
  align,
  maxWidth,
  maxHeight,
  paperWidthPx,
  paperDots,
}: {
  src: string;
  align: Align;
  maxWidth?: number;
  maxHeight?: number;
  paperWidthPx: number;
  paperDots: number;
}) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const loadable = /^https?:\/\//i.test(src) || src.startsWith('data:') || src.startsWith('blob:');

  useEffect(() => {
    setSize(null);
    setFailed(false);
    if (!src || !loadable) {
      setFailed(true);
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      setSize(fitPrintSize(img.naturalWidth, img.naturalHeight, maxWidth ?? paperDots, maxHeight ?? null));
    };
    img.onerror = () => setFailed(true);
    img.src = src;
  }, [src, loadable, maxWidth, maxHeight, paperDots]);

  const dot = paperWidthPx / paperDots;
  const cssW = size ? size.width * dot : paperWidthPx;
  const cssH = size ? size.height * dot : 20;
  const justify = align === 'rt' ? 'flex-end' : align === 'lt' ? 'flex-start' : 'center';

  return (
    <div className="flex" style={{ justifyContent: justify }}>
      {failed || !src ? (
        <div className="text-neutral-400" style={{ width: paperWidthPx }}>[图片]</div>
      ) : (
        <img
          src={src}
          alt=""
          className="block max-w-none"
          style={{
            width: cssW || undefined,
            height: cssH || undefined,
            imageRendering: 'pixelated',
          }}
        />
      )}
    </div>
  );
}

function CommandEditor({
  command,
  onChange,
}: {
  command: Command;
  onChange: (cmd: Command) => void;
}) {
  switch (command.op) {
    case 'text':
      return (
        <div className="space-y-3">
          <Field label="文本">
            <Input value={command.text} onChange={(e) => onChange({ ...command, text: e.target.value })} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AlignField value={command.align} onChange={(align) => onChange({ ...command, align })} />
            <StyleField value={command.style} onChange={(style) => onChange({ ...command, style })} />
            <Field label="字号 0-7">
              <Input
                type="number"
                min={0}
                max={7}
                value={command.size?.[0] ?? 0}
                onChange={(e) => {
                  const n = Math.min(7, Math.max(0, Number(e.target.value) || 0));
                  onChange({ ...command, size: [n, n] });
                }}
              />
            </Field>
          </div>
        </div>
      );
    case 'line':
      return (
        <Field label="字符">
          <Input value={command.char ?? '-'} onChange={(e) => onChange({ ...command, char: e.target.value })} />
        </Field>
      );
    case 'feed':
      return (
        <Field label="行数">
          <Input
            type="number"
            min={1}
            value={command.n ?? 1}
            onChange={(e) => onChange({ ...command, n: Number(e.target.value) || 1 })}
          />
        </Field>
      );
    case 'wrap':
      return (
        <div className="space-y-3">
          <Field label="文本">
            <Textarea value={command.text} onChange={(e) => onChange({ ...command, text: e.target.value })} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="缩进">
              <Input value={command.indent ?? ''} onChange={(e) => onChange({ ...command, indent: e.target.value })} />
            </Field>
            <AlignField value={command.align} onChange={(align) => onChange({ ...command, align })} />
          </div>
        </div>
      );
    case 'field':
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="标签">
            <Input value={command.label} onChange={(e) => onChange({ ...command, label: e.target.value })} />
          </Field>
          <Field label="内容">
            <Input value={command.value} onChange={(e) => onChange({ ...command, value: e.target.value })} />
          </Field>
        </div>
      );
    case 'qr':
    case 'pdf417':
      return (
        <div className="space-y-3">
          <Field label="内容">
            <Input value={command.data} onChange={(e) => onChange({ ...command, data: e.target.value })} />
          </Field>
          <AlignField value={command.align} onChange={(align) => onChange({ ...command, align })} />
        </div>
      );
    case 'barcode':
      return (
        <div className="space-y-3">
          <Field label="内容">
            <Input value={command.data} onChange={(e) => onChange({ ...command, data: e.target.value })} />
          </Field>
          <Field label="类型">
            <Input value={command.type} onChange={(e) => onChange({ ...command, type: e.target.value })} />
          </Field>
        </div>
      );
    case 'image':
      return (
        <div className="space-y-3">
          <Field label="图片 URL / 本地路径">
            <Input value={command.src} onChange={(e) => onChange({ ...command, src: e.target.value })} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AlignField value={command.align} onChange={(align) => onChange({ ...command, align })} />
            <Field label="最大宽度（点）">
              <Input
                type="number"
                min={1}
                placeholder="默认纸宽"
                value={command.maxWidth ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  onChange({
                    ...command,
                    maxWidth: raw === '' ? undefined : Math.max(1, Number(raw) || 1),
                  });
                }}
              />
            </Field>
          </div>
        </div>
      );
    case 'cut':
      return (
        <Field label="切纸">
          <Select
            value={command.partial === false ? 'full' : 'partial'}
            onValueChange={(v) => onChange({ ...command, partial: v === 'partial' })}
          >
            <SelectTrigger className="h-10 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="partial">半切</SelectItem>
              <SelectItem value="full">全切</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      );
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function AlignField({ value, onChange }: { value?: Align; onChange: (v: Align) => void }) {
  return (
    <Field label="对齐">
      <Select value={value ?? 'lt'} onValueChange={(v) => onChange(v as Align)}>
        <SelectTrigger className="h-10 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="lt">左</SelectItem>
          <SelectItem value="ct">中</SelectItem>
          <SelectItem value="rt">右</SelectItem>
        </SelectContent>
      </Select>
    </Field>
  );
}

function StyleField({ value, onChange }: { value?: TextStyle; onChange: (v: TextStyle) => void }) {
  return (
    <Field label="样式">
      <Select value={value ?? 'normal'} onValueChange={(v) => onChange(v as TextStyle)}>
        <SelectTrigger className="h-10 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="normal">普通</SelectItem>
          <SelectItem value="b">加粗</SelectItem>
          <SelectItem value="i">斜体</SelectItem>
          <SelectItem value="u">下划线</SelectItem>
        </SelectContent>
      </Select>
    </Field>
  );
}
