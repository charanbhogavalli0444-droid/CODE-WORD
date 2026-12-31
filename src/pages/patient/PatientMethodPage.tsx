import { ArrowLeft, ArrowRight, CheckSquare, FilePenLine, Mic } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDraftNote } from '../../contexts/DraftNoteContext';
import type { CommunicationMethod } from '../../types/codeword';

interface MethodOption {
  id: CommunicationMethod;
  title: string;
  description: string;
  ctaLabel: string;
  targetRoute: string;
  icon: typeof FilePenLine;
}

const METHOD_OPTIONS: MethodOption[] = [
  {
    id: 'write',
    title: 'Write it down.',
    description: 'Describe what you are experiencing quietly, in your own words.',
    ctaLabel: 'Write my note',
    targetRoute: '/patient/write',
    icon: FilePenLine,
  },
  {
    id: 'voice',
    title: 'Record your voice.',
    description: 'Speak softly in a private space. Only your approved doctor can listen.',
    ctaLabel: 'Open voice recorder',
    targetRoute: '/patient/record',
    icon: Mic,
  },
  {
    id: 'guided',
    title: 'Answer simple questions.',
    description: 'Follow gentle prompts if a blank page feels overwhelming.',
    ctaLabel: 'Answer simple questions',
    targetRoute: '/patient/write?mode=guided',
    icon: CheckSquare,
  },
];

export function PatientMethodPage() {
  const { draft, updateDraft } = useDraftNote();
  const [selected, setSelected] = useState<CommunicationMethod>(draft.communicationMethod || 'write');
  const navigate = useNavigate();

  const currentOption = METHOD_OPTIONS.find((m) => m.id === selected) ?? METHOD_OPTIONS[0];

  const handleContinue = () => {
    updateDraft({ communicationMethod: selected });
    navigate(currentOption.targetRoute);
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased">
      <div className="min-h-screen max-w-[440px] mx-auto px-gutter-lg py-gutter-lg flex flex-col justify-between">
        <div>
          <header className="flex items-center justify-between mb-gutter-lg">
            <Link
              to="/patient/dashboard"
              aria-label="Back to dashboard"
              className="inline-flex items-center justify-center w-11 h-11 rounded bg-light-surface-container-low text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-tangerine" aria-hidden="true" />
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Step 1 of 3
              </span>
            </div>
          </header>

          <main className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-2">
              <h1 className="font-headline text-headline-lg-mobile text-light-on-surface text-balance">
                How would you like to tell us?
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                Pick whichever feels easiest right now. You can add a voice note later too.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-md" role="radiogroup" aria-label="Communication method">
              {METHOD_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isSelected = selected === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setSelected(option.id)}
                    className={`text-left w-full p-gutter-md rounded-md border-2 flex flex-col gap-2 transition-colors duration-state-change focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary ${
                      isSelected
                        ? 'bg-light-surface-container-low border-light-primary'
                        : 'bg-light-surface border-light-outline-variant hover:border-light-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 w-full">
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-10 h-10 rounded inline-flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-cobalt text-on-cobalt'
                              : 'bg-light-surface-container-low text-light-primary'
                          }`}
                          aria-hidden="true"
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <h2 className="font-title text-title-lg text-light-on-surface">
                          {option.title}
                        </h2>
                      </div>
                      <span
                        className={`w-3 h-3 rounded-full shrink-0 ${
                          isSelected ? 'bg-tangerine' : 'bg-light-outline-variant'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="font-body text-body-md text-light-on-surface-variant pl-[52px]">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </main>
        </div>

        <footer className="pt-gutter-lg flex flex-col gap-3">
          <button
            type="button"
            onClick={handleContinue}
            className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 rounded bg-light-primary text-light-on-primary font-label text-label-lg transition-colors duration-state-change hover:bg-cobalt-deep"
          >
            <span>{currentOption.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </footer>
      </div>
    </div>
  );
}
