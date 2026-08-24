import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { fetchStatus, type StatusPayload } from '@/lib/api';

export function StatusPage() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const next = await fetchStatus();
        if (alive) {
          setData(next);
          setError('');
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : String(err));
      }
    };
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const online = data?.agents.length ?? 0;
  const windowSec = Math.round((data?.publicPrint.windowMs ?? 0) / 1000);

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-2xl border bg-card">
        <div className="grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground">打印服务</p>
            <div className="mt-2 flex items-center gap-2">
              <span className={`size-2 rounded-full ${online > 0 ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
              <p className="text-lg font-semibold">{online > 0 ? `${online} 台在线` : '离线'}</p>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">由 print-service 连入 /agent</p>
            {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground">公开打印</p>
            <p className="mt-2 text-lg font-semibold">
              {data?.publicPrint.enabled ? '已开启' : '已关闭'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data?.publicPrint.max ?? '-'} 次 / {windowSec} 秒 · 设计页默认走此接口
            </p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border bg-card">
        <div className="border-b px-4 py-3 sm:px-5">
          <h2 className="text-sm font-medium">接入设备</h2>
        </div>
        {(data?.agents ?? []).length ? (
          <ul className="divide-y">
            {data?.agents.map((agent) => (
              <li key={agent.id} className="px-4 py-3 sm:px-5">
                <p className="font-medium">{agent.client}</p>
                <p className="text-xs text-muted-foreground">{new Date(agent.connectedAt).toLocaleString()}</p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">{agent.id}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">还没有打印服务连上来。</p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border bg-card">
        <div className="border-b px-4 py-3 sm:px-5">
          <h2 className="text-sm font-medium">最近任务</h2>
          <p className="text-xs text-muted-foreground">内存中保留最近 30 条</p>
        </div>
        {(data?.jobs ?? []).length ? (
          <ul className="divide-y">
            {(data?.jobs ?? []).slice(0, 12).map((job) => (
              <li key={`${job.id}-${job.at}`} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs">{job.id}</p>
                  <p className="text-xs text-muted-foreground">{job.source}</p>
                  {job.error ? <p className="text-xs text-destructive">{job.error}</p> : null}
                </div>
                <Badge variant={job.ok ? 'default' : 'destructive'}>{job.ok ? '成功' : '失败'}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 py-6 text-sm text-muted-foreground sm:px-5">暂无任务</p>
        )}
      </section>
    </div>
  );
}
