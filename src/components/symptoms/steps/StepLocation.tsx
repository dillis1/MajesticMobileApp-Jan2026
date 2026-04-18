import React from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import { Colors, Radii } from '../../../constants/designTokens';
import RadioList from '../RadioList';
import { SYMPTOM_LOCATIONS, OTHER_LOCATION } from '../../../content/symptomLocations';
import { WIZARD_COPY } from '../../../content/symptomWizardCopy';

interface Props {
  location: string | null;
  locationCustom: string;
  onChangeLocation: (v: string) => void;
  onChangeCustom: (v: string) => void;
}

export default function StepLocation({ location, locationCustom, onChangeLocation, onChangeCustom }: Props) {
  return (
    <View style={styles.container}>
      <RadioList
        options={SYMPTOM_LOCATIONS.map(l => ({ value: l, label: l }))}
        value={location}
        onChange={onChangeLocation}
      />
      {location === OTHER_LOCATION && (
        <TextInput
          style={styles.input}
          placeholder={WIZARD_COPY.location.otherPlaceholder}
          placeholderTextColor={Colors.TEXT_TERTIARY}
          value={locationCustom}
          onChangeText={onChangeCustom}
          maxLength={100}
          autoFocus
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  input: {
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.TILE,
    paddingVertical: 12,
    paddingHorizontal: 14,
    color: Colors.TEXT_WHITE,
    fontSize: 15,
    backgroundColor: Colors.BG_CARD,
  },
});
