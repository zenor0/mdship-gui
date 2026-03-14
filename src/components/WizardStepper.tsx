import React from 'react';
import { Check, Loader2 } from 'lucide-react';
import { ProcessStatus } from '../shared/types';
import { useTranslation } from 'react-i18next';

interface WizardStepperProps {
  status: ProcessStatus;
  onStepClick: (stepId: string) => void;
}

export const WizardStepper: React.FC<WizardStepperProps> = ({ status, onStepClick }) => {
  const { t } = useTranslation();

  const steps = [
    { id: 'upload', label: t('wizard.upload'), states: [ProcessStatus.IDLE] },
    {
      id: 'review',
      label: t('wizard.review'),
      states: [ProcessStatus.ANALYZING, ProcessStatus.MISSING_ASSETS],
    },
    {
      id: 'result',
      label: t('wizard.result'),
      states: [ProcessStatus.PROCESSING, ProcessStatus.COMPLETED],
    },
  ];

  const getCurrentStepIndex = () => {
    if (status === ProcessStatus.ERROR) return 1;
    return steps.findIndex((s) => s.states.includes(status)) !== -1
      ? steps.findIndex((s) => s.states.includes(status))
      : 2; // Default to Result (index 2)
  };

  const currentIdx = getCurrentStepIndex();

  return (
    <div className="w-full max-w-2xl mx-auto mb-6 px-4 select-none">
      <div className="relative flex justify-between">
        {/* Connection Line Background */}
        <div className="absolute top-4 left-0 w-full h-[2px] bg-zinc-100 dark:bg-zinc-800 -z-10 -translate-y-1/2 rounded-full"></div>

        {/* Active Progress Line */}
        <div
          className="absolute top-4 left-0 h-[2px] bg-zinc-900 dark:bg-zinc-100 -z-10 -translate-y-1/2 rounded-full transition-all duration-500 ease-in-out"
          style={{ width: `${(currentIdx / (steps.length - 1)) * 100}%` }}
        ></div>

        {steps.map((step, idx) => {
          const isCompleted = idx < currentIdx;
          const isCurrent = idx === currentIdx;
          const isPending = idx > currentIdx;

          // Only allow clicking previous steps (like Upload) to go back
          const isClickable = idx < currentIdx || (idx === 0 && status !== ProcessStatus.IDLE);

          return (
            <div
              key={step.id}
              onClick={() => isClickable && onStepClick(step.id)}
              className={`
                    flex flex-col items-center gap-2 px-2 bg-zinc-50 dark:bg-zinc-950
                    ${isClickable ? 'cursor-pointer group' : 'cursor-default'}
                `}
            >
              <div
                className={`
                  w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all duration-300 z-10
                  ${
                    isCompleted
                      ? 'bg-zinc-900 border-zinc-900 text-white dark:bg-zinc-100 dark:border-zinc-100 dark:text-zinc-900'
                      : ''
                  }
                  ${
                    isCurrent
                      ? 'bg-white dark:bg-zinc-900 border-zinc-900 dark:border-zinc-100 text-zinc-900 dark:text-zinc-100 shadow-md scale-110'
                      : ''
                  }
                  ${
                    isPending
                      ? 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-300 dark:text-zinc-700'
                      : ''
                  }
                  ${isClickable && !isCurrent ? 'group-hover:border-zinc-400 dark:group-hover:border-zinc-600' : ''}
                `}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4" />
                ) : isCurrent &&
                  (status === ProcessStatus.ANALYZING || status === ProcessStatus.PROCESSING) ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span className="text-xs font-bold">{idx + 1}</span>
                )}
              </div>

              <span
                className={`
                  text-xs font-medium transition-colors duration-300
                  ${isCurrent ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-400 dark:text-zinc-600'}
                  ${isClickable ? 'group-hover:text-zinc-600 dark:group-hover:text-zinc-300' : ''}
                `}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
