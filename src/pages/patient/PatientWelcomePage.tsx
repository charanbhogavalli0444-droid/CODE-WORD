import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HeroCornerBrackets } from '../../components/CornerBrackets';
import { useAuth } from '../../contexts/AuthContext';

export function PatientWelcomePage() {
  const { user, isApprovedDoctor } = useAuth();

  return (
    <div className="min-h-screen bg-cobalt text-on-cobalt font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between">
        {/* Top Brand Header */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-tangerine inline-block" aria-hidden="true" />
            <span className="font-display text-title-md tracking-tight text-on-cobalt">
              CODEWORD
            </span>
          </div>
          <Link
            to={isApprovedDoctor ? '/doctor/retrieve' : '/doctor/login'}
            className="font-label text-label-sm text-on-cobalt/90 hover:text-on-cobalt underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Doctor Portal
          </Link>
        </header>

        {/* Expressive Centerpiece Hero */}
        <main className="flex flex-col gap-gutter-lg my-auto py-gutter-xl">
          <div className="relative p-gutter-md">
            <HeroCornerBrackets />
            <h1 className="font-display text-display-lg-mobile sm:text-[38px] sm:leading-[42px] text-on-cobalt text-balance">
              Some things are hard to say.
            </h1>
          </div>

          <p className="font-body text-body-lg text-on-cobalt/90 text-pretty max-w-prose px-gutter-sm">
            You don&apos;t have to explain everything out loud. Share your concern privately, in your own words.
          </p>
        </main>

        {/* Bottom Action & Privacy Reassurance */}
        <footer className="flex flex-col gap-gutter-md pt-gutter-md">
          <Link
            to={user ? '/patient/create' : '/patient/login?next=/patient/create'}
            className="w-full inline-flex items-center justify-between px-6 py-4 rounded bg-on-cobalt text-cobalt font-label text-label-lg transition-colors duration-state-change hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tangerine"
          >
            <span>Start privately</span>
            <span
              className="w-7 h-7 rounded-full bg-tangerine text-on-cobalt inline-flex items-center justify-center"
              aria-hidden="true"
            >
              <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
            </span>
          </Link>

          <div className="flex items-center justify-center gap-4 text-center">
            <Link
              to={user ? '/patient/dashboard' : '/patient/login?next=/patient/dashboard'}
              className="font-label text-label-sm text-on-cobalt/90 hover:text-on-cobalt underline-offset-4 hover:underline"
            >
              {user ? 'My notes & requests' : 'Sign in to my notes'}
            </Link>
            <span className="text-on-cobalt/40" aria-hidden="true">·</span>
            <Link
              to="/patient/settings"
              className="font-label text-label-sm text-on-cobalt/90 hover:text-on-cobalt underline-offset-4 hover:underline"
            >
              Privacy notice
            </Link>
          </div>

          <div className="flex flex-col items-center gap-1 text-center pt-gutter-xs">
            <p className="font-label text-label-sm text-on-cobalt/90">
              Your concern. Your choice. No judgement.
            </p>
            <p className="font-label text-label-sm text-tangerine-soft">
              Say it without saying it.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
