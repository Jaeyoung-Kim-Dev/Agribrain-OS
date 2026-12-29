import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Bot, Layers, Sprout } from 'lucide-react';
import { FarmOperationsView } from './components/FarmOperationsView';
import { AiPlatformView } from './components/AiPlatformView';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 15,
      retry: 1,
    },
  },
});

type ActiveTab = 'operations' | 'ai-platform';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('operations');

  return (
    <QueryClientProvider client={queryClient}>
      <div className='min-h-screen flex flex-col'>
        {/* Top Navigation Header */}
        <header className='bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-10'>
          <div className='max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4'>
            <div className='flex items-center gap-2.5'>
              <div className='p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400'>
                <Sprout className='w-5 h-5' />
              </div>
              <div>
                <div className='flex items-center gap-2'>
                  <span className='font-bold tracking-tight text-base'>
                    AgriBrain OS
                  </span>
                  <span className='text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'>
                    The Brain Behind The Barn
                  </span>
                </div>
              </div>
            </div>

            {/* Product Switcher Tabs */}
            <nav className='flex items-center gap-1.5 bg-slate-800/90 p-1 rounded-xl'>
              <button
                type='button'
                onClick={() => setActiveTab('operations')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  activeTab === 'operations'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Bot className='w-3.5 h-3.5' />
                Farm Ops & Agent Copilot
              </button>

              <button
                type='button'
                onClick={() => setActiveTab('ai-platform')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  activeTab === 'ai-platform'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className='w-3.5 h-3.5' />
                Internal AI Platform (Eval & Traces)
              </button>
            </nav>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className='flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6'>
          {activeTab === 'operations' ? (
            <FarmOperationsView />
          ) : (
            <AiPlatformView />
          )}
        </main>
      </div>
    </QueryClientProvider>
  );
}
