// Inlined at build time, like the script tag in app/layout.tsx, so the notice
// appears exactly when the script does.
const hasAnalytics = Boolean(process.env.NEXT_PUBLIC_FATHOM_SITE_ID);

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border-subtle">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 px-4 py-5 text-[13px] text-muted sm:flex-row sm:px-6">
        <span>
          No cookies.
          {hasAnalytics && (
            <>
              {" "}
              Page visits are counted with{" "}
              <a href="https://usefathom.com" className="underline underline-offset-2 transition-colors hover:text-foreground">
                Fathom
              </a>
              .
            </>
          )}
        </span>
        <span className="flex items-center gap-2">
          <a href="https://github.com/natedotid/tst.dev" className="transition-colors hover:text-foreground">
            Source code
          </a>
          <span aria-hidden className="text-faint">·</span>
          <a href="https://nate.id" className="transition-colors hover:text-foreground">
            Built by Nate
          </a>
        </span>
      </div>
    </footer>
  );
}
