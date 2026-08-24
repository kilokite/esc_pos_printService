import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DesignerPage } from '@/pages/DesignerPage';
import { StatusPage } from '@/pages/StatusPage';

export function App() {
  return (
    <Tabs defaultValue="status" className="min-h-dvh gap-0">
      <header className="sticky top-0 z-20 border-b bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="text-base font-semibold tracking-tight">print-hub</h1>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              打印中枢 · 接入 print-service
            </p>
          </div>
          <TabsList className="grid h-10 w-[168px] shrink-0 grid-cols-2">
            <TabsTrigger value="status">状态</TabsTrigger>
            <TabsTrigger value="design">设计</TabsTrigger>
          </TabsList>
        </div>
      </header>
      <main className="px-3 py-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6 sm:py-5">
        <TabsContent value="status" className="mt-0 outline-none">
          <StatusPage />
        </TabsContent>
        <TabsContent value="design" className="mt-0 outline-none">
          <DesignerPage />
        </TabsContent>
      </main>
    </Tabs>
  );
}
