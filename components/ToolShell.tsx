import Navbar from '@/components/Navbar';
import Sidebar from '@/components/Sidebar';

// Shared page frame for the free tools.
export default function ToolShell({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex flex-col md:flex-row max-w-7xl mx-auto">
        <Sidebar />
        <main className="flex-1 min-w-0 p-4 md:p-8">
          <div className="max-w-3xl">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800 mb-1">{title}</h1>
            <p className="text-sm text-gray-500 mb-5">{intro}</p>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
