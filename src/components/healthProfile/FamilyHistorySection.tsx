import React from 'react';
import SectionCard from './SectionCard';
import CheckboxList from '../symptoms/CheckboxList';
import { FAMILY_HISTORY_OPTIONS, UserProfileResponse } from '../../types/healthProfile';

interface Props {
  draft: UserProfileResponse;
  patch: (p: Partial<UserProfileResponse>) => void;
}

const KEYS = {
  'Heart disease': 'familyHeart',
  Diabetes: 'familyDiabetes',
  Cancer: 'familyCancer',
  Stroke: 'familyStroke',
} as const;

export default function FamilyHistorySection({ draft, patch }: Props) {
  const values = FAMILY_HISTORY_OPTIONS.filter(label => {
    const key = KEYS[label as keyof typeof KEYS];
    return draft[key] === true;
  });

  const toggle = (label: string) => {
    const key = KEYS[label as keyof typeof KEYS];
    const current = draft[key];
    patch({ [key]: current === true ? false : true } as any);
  };

  return (
    <SectionCard
      label="FAMILY HISTORY"
      subtitle="Check any condition that runs in your immediate family"
    >
      <CheckboxList options={FAMILY_HISTORY_OPTIONS} values={values} onToggle={toggle} />
    </SectionCard>
  );
}
