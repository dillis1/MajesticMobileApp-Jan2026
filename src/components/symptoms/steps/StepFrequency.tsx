import React from 'react';
import RadioList from '../RadioList';
import { FREQUENCY_OPTIONS, Frequency } from '../../../types/symptoms';

interface Props {
  value: Frequency | null;
  onChange: (v: Frequency) => void;
}

export default function StepFrequency({ value, onChange }: Props) {
  return (
    <RadioList
      options={FREQUENCY_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
      value={value}
      onChange={v => onChange(v as Frequency)}
    />
  );
}
