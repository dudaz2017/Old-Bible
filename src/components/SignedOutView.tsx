import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutViewProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignedOutView({
  onSignIn,
  isSigningIn,
  notice,
}: SignedOutViewProps) {
  return (
    <div className="min-h-screen bg-[#202328] text-[#F3F5F7] flex flex-col">
      {/* Minimalist Top Header */}
      <header className="w-full border-b border-[#323740]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-6 py-5 sm:px-10">
          <a
            href="/"
            className="font-display text-xl font-semibold tracking-tight text-[#F3F5F7] whitespace-nowrap shrink-0"
          >
            Links
          </a>
        </div>
      </header>

      {/* Main Connect Section */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-16 sm:px-10">
        <div className="grid w-full grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#F3F5F7] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12] [text-wrap:balance]">
              One clean page for your PDFs and document links.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#B5BDC9] tracking-[0.005em]">
              Sign in to access your saved PDFs and link buttons with one-click
              inline preview and direct downloads.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              />
            </div>

            {notice && (
              <p
                role="alert"
                className="mt-4 max-w-md text-sm text-[#FCA5A5]"
              >
                {notice}
              </p>
            )}
          </div>

          <div className="lg:col-span-5 lg:pt-2">
            <div className="border-t border-[#323740] pt-6">
              <h2 className="font-display text-sm font-semibold text-[#F3F5F7]">
                Included on your page
              </h2>
              <dl className="mt-5 space-y-5 text-sm">
                <div className="border-b border-[#2E333C] pb-4">
                  <dt className="font-medium text-[#F3F5F7]">
                    Instant PDF preview &amp; download
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[#9BA4B3]">
                    Open documents directly in the page or download them with a
                    single click.
                  </dd>
                </div>
                <div className="border-b border-[#2E333C] pb-4">
                  <dt className="font-medium text-[#F3F5F7]">
                    Upload &amp; organize links
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[#9BA4B3]">
                    Upload new PDFs, add custom web links, and pin important
                    documents to the top.
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-[#F3F5F7]">
                    Private account storage
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[#9BA4B3]">
                    Your files, labels, and saved links stay synced to your own
                    account automatically.
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full border-t border-[#2E333C]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5 text-xs text-[#98A2B2] sm:px-10">
          <span>Links</span>
        </div>
      </footer>
    </div>
  );
}
