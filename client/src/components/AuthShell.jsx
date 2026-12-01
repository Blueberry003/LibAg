// Shared frame for the Login and Register pages
export default function AuthShell({ title, children }) {
  return (
    <div className="min-h-screen md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="bg-rail px-6 py-6 text-surface md:flex md:flex-col md:justify-between md:p-12">
        <p className="font-display text-5xl font-bold leading-none">LibAg</p>
        <p className="hidden max-w-sm font-display text-5xl font-bold leading-[1.05] md:block">
          Library Access and Governance System
        </p>
      </section>
      <main className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm">
          <h1 className="mb-6 text-5xl">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
