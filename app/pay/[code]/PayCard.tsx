export default function PayCard({ children }: { children: React.ReactNode }) {
  return (
    <main dir="rtl" className="min-h-screen flex items-center justify-center px-4 pt-8 pb-28" style={{ background: '#0B1628', color: '#F4EBDD' }}>
      <div className="max-w-md w-full rounded-2xl border-2 p-6 sm:p-8 text-center space-y-6" style={{ borderColor: '#D9A25F', background: '#162A49' }}>
        {children}
      </div>
    </main>
  )
}
