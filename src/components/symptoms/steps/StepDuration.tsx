import React from 'react';
import RadioList from '../RadioList';
import { DURATION_OPTIONS, Duration } from '../../../types/symptoms';

interface Props {
  value: Duration | null;
  onChange: (v: Duration) => void;
}

export default function StepDuration({ value, onChange }: Props) {
  return (
    <RadioList
      options={DURATION_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
      value={value}
      onChange={v => onChange(v as Duration)}
    />
  );
}
