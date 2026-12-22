import { createFileRoute, Link } from '@tanstack/react-router';
import { DEMO } from '@/core/client';
import { DataText } from '@/components/data-text';
import { DISCLAIMER } from '@/lib/disclaimer';
import { pageTitle } from '@/lib/page-title';
import { linkClass } from '@/lib/styles';

export const Route = createFileRoute('/about')({
  component: AboutPage,
  head: () => ({ meta: [{ title: pageTitle('About') }] }),
});

function AboutPage() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="max-w-prose space-y-6 text-sm">
        <div className="space-y-3">
          <h1 className="text-xl font-semibold">About SerialFit</h1>
          <p>
            SerialFit answers whether a part fits a machine by its serial number. When the records
            cannot answer, it says Unknown and explains why. It has two halves:
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>The Fit check</strong> gives every part an answer: Fits, Replaced, No fit or
              Unknown.
            </li>
            <li>
              <strong>The Fitment desk</strong> is where staff fix the records behind the Unknown
              answers.
            </li>
          </ul>
        </div>
        <div className="space-y-3">
          <h2 className="text-base font-semibold">Try it in 3 minutes</h2>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              <Link
                to="/"
                search={{ model: DEMO.modelId, serial: DEMO.serial, status: ['unknown'] }}
                className={linkClass}
              >
                <DataText>Check Brannvik Varde 25 at BFB-31000</DataText>
              </Link>
              . 6 answers are Unknown.
            </li>
            <li>Open one of those parts to see the gap in its serial ranges.</li>
            <li>
              <Link to="/desk" search={{ kind: 'gap' }} className={linkClass}>
                Open the gaps in the desk
              </Link>
              . Suppose the maker&apos;s parts book shows that the later parts start at{' '}
              <DataText>BFB-30000</DataText>. Stage that for the first three gaps, save, and check
              the machine again: nothing is Unknown.
            </li>
          </ol>
          <p>
            Fixes you save are visible only in this browser. &quot;Reset demo data&quot; removes
            them.
          </p>
        </div>
        <p>
          The source code, tests and design notes are on{' '}
          <a href="https://github.com/shubham-cpp/serialfit" className={linkClass}>
            GitHub
          </a>
          .
        </p>
        <p className="text-muted-foreground">{DISCLAIMER}</p>
      </div>
    </section>
  );
}
