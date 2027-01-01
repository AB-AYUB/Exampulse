import { QuestionSourceMode } from '../types';

export interface QuestionModeOption {
  id: QuestionSourceMode;
  label: string;
  shortLabel: string;
  description: string;
  badgeText: string;
}

export const DEFAULT_QUESTION_MODE: QuestionSourceMode = 'source_plus_new';

export const QUESTION_MODE_OPTIONS: QuestionModeOption[] = [
  {
    id: 'source_only',
    label: 'Sources Only',
    shortLabel: 'Sources Only',
    description: 'Strictly facts, definitions, and details directly from your uploaded files.',
    badgeText: 'Direct from Sources'
  },
  {
    id: 'source_plus_new',
    label: 'Sources + Intellectual New',
    shortLabel: 'Sources + New',
    description: 'Balanced mix of source-based questions and new analytical questions inspired by them.',
    badgeText: 'Sources + Intellectual New'
  },
  {
    id: 'intellectual_new',
    label: 'New Intellectual Only',
    shortLabel: 'New Intellectual',
    description: '100% original reasoning, scenario, and deep-thinking questions inspired by your sources.',
    badgeText: 'New Intellectual Questions'
  }
];

export const QUESTION_MODE_MAP: Record<QuestionSourceMode, QuestionModeOption> = {
  source_only: QUESTION_MODE_OPTIONS[0],
  source_plus_new: QUESTION_MODE_OPTIONS[1],
  intellectual_new: QUESTION_MODE_OPTIONS[2]
};
