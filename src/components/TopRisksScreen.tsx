import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radii, Spacing, Typography } from '../constants/designTokens';
import { useTopRisks } from '../hooks/useTopRisks';
import RiskCard from './topRisks/RiskCard';
import TestCard from './topRisks/TestCard';
import AgeSexForm from './topRisks/AgeSexForm';
import StepFooter from './topRisks/StepFooter';
import type { Risk } from '../types/topRisks';
import {
  isTopRisksCompleted,
  markTopRisksCompleted,
} from '../services/TopRisksCompletion';

interface Props {
  onBack: () => void;
  tabBarHeight: number;
}

export default function TopRisksScreen({ onBack, tabBarHeight }: Props) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [showAllTests, setShowAllTests] = useState(false);
  const [booted, setBooted] = useState(false);
  const [wasCompleted, setWasCompleted] = useState(false);

  // Boot: read persisted completion flag and land on the right step before
  // rendering the body. Effects below are gated on `booted` so Step 0's
  // auto-fetch never fires for a completed user.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const done = await isTopRisksCompleted();
      if (cancelled) return;
      setWasCompleted(done);
      if (done) setStep(1);
      setBooted(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const {
    profile,
    profileLoaded,
    setProfileOverride,
    population,
    personalized,
    nextTests,
    getEducation,
    loadPopulation,
    loadPersonalized,
    loadNextTests,
  } = useTopRisks();

  const hasAgeSex = typeof profile.age === 'number' && !!profile.sex;

  // Auto-fetch Step 0 when profile age/sex available
  useEffect(() => {
    if (
      booted &&
      step === 0 &&
      profileLoaded &&
      hasAgeSex &&
      !population.data &&
      !population.loading &&
      !population.error
    ) {
      loadPopulation(profile.age as number, profile.sex as string);
    }
  }, [booted, step, profileLoaded, hasAgeSex, profile.age, profile.sex, population, loadPopulation]);

  // Auto-fetch Step 1 on entry
  useEffect(() => {
    if (booted && step === 1 && !personalized.data && !personalized.loading && !personalized.error) {
      loadPersonalized();
    }
  }, [booted, step, personalized, loadPersonalized]);

  // Auto-fetch Step 2 on entry
  useEffect(() => {
    if (booted && step === 2 && !nextTests.data && !nextTests.loading && !nextTests.error) {
      loadNextTests();
    }
  }, [booted, step, nextTests, loadNextTests]);

  const renderRiskList = (risks: Risk[]) => {
    const filtered = risks.filter(
      r => r && typeof r.diseaseName === 'string' && r.diseaseName.length > 0,
    );
    if (filtered.length === 0) {
      return <Text style={styles.emptyText}>No risks to show yet.</Text>;
    }
    return filtered.map(r => (
      <RiskCard key={`${r.rank}-${r.diseaseName}`} risk={r} education={getEducation(r.diseaseName)} />
    ));
  };

  const renderStep0 = () => {
    if (!profileLoaded) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
        </View>
      );
    }
    if (!hasAgeSex) {
      return (
        <AgeSexForm
          initialAge={profile.age}
          initialSex={profile.sex}
          onSubmit={(age, sex) => {
            setProfileOverride({ age, sex });
            loadPopulation(age, sex);
          }}
        />
      );
    }
    if (population.loading) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
          <Text style={styles.stateText}>Loading population risks…</Text>
        </View>
      );
    }
    if (population.error) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.errorText}>{population.error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() =>
              hasAgeSex && loadPopulation(profile.age as number, profile.sex as string)
            }
          >
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!population.data) return null;
    return <>{renderRiskList(population.data.risks ?? [])}</>;
  };

  const renderStep1 = () => {
    if (personalized.loading) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
          <Text style={styles.stateText}>Loading your personalized risks…</Text>
        </View>
      );
    }
    if (personalized.error) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.errorText}>{personalized.error}</Text>
          <Text style={styles.subtleText}>
            Your personalized risks will appear after you complete your profile on the web app.
          </Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadPersonalized()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!personalized.data) return null;
    const risks = personalized.data.risks ?? [];
    if (risks.length === 0) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.stateText}>
            Your personalized risks will appear after you complete your profile on the web app.
          </Text>
        </View>
      );
    }
    return <>{renderRiskList(risks)}</>;
  };

  const renderStep2 = () => {
    if (nextTests.loading) {
      return (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.BLUE} />
          <Text style={styles.stateText}>Generating your test recommendations…</Text>
          <Text style={styles.subtleText}>This can take up to 30 seconds on first load.</Text>
        </View>
      );
    }
    if (nextTests.error) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.errorText}>{nextTests.error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadNextTests()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!nextTests.data) return null;
    const top3 = nextTests.data.top3 ?? [];
    const top10 = nextTests.data.top10 ?? [];
    if (top3.length === 0 && top10.length === 0) {
      return (
        <View style={styles.centerState}>
          <Text style={styles.stateText}>No recommendations yet.</Text>
        </View>
      );
    }
    const extras = top10.slice(3);
    return (
      <>
        {nextTests.data.fallback && (
          <View style={styles.fallbackBanner}>
            <Text style={styles.fallbackText}>
              Using baseline recommendations — personalized AI unavailable right now.
            </Text>
          </View>
        )}
        {top3.map((t, i) => (
          <TestCard key={`top3-${i}-${t.metric}`} test={t} rank={i + 1} />
        ))}
        {showAllTests &&
          extras.map((t, i) => (
            <TestCard key={`extra-${i}-${t.metric}`} test={t} rank={i + 4} />
          ))}
        {extras.length > 0 && (
          <TouchableOpacity
            style={styles.expandBtn}
            activeOpacity={0.7}
            onPress={() => setShowAllTests(v => !v)}
          >
            <Text style={styles.expandText}>
              {showAllTests ? 'Show less ↑' : `See all ${top10.length} tests ↓`}
            </Text>
          </TouchableOpacity>
        )}
      </>
    );
  };

  const titleFor = (s: number) =>
    s === 0 ? 'Top Risks for Your Age & Sex'
    : s === 1 ? 'Your Personalized Top Risks'
    : 'Your Most Important Next Tests';

  const subtitleFor = (s: number) =>
    s === 0 ? 'Based on population data.'
    : s === 1 ? ''
    : 'Tests that will give you the clearest picture.';

  const handleNext = () => {
    if (step < 2) setStep((step + 1) as 0 | 1 | 2);
  };
  const handlePrev = () => {
    // Completed users on Step 1 pop back to the Hub rather than revisiting
    // Step 0 (population risks) which they've already seen.
    if (wasCompleted && step === 1) {
      onBack();
      return;
    }
    if (step > 0) setStep((step - 1) as 0 | 1 | 2);
  };
  const handleDone = () => {
    // Fire-and-forget: don't block the pop on an AsyncStorage write.
    markTopRisksCompleted();
    onBack();
  };

  const step0NextDisabled = !hasAgeSex || !population.data;
  const step1NextDisabled = !personalized.data;

  return (
    <View style={[styles.root, { backgroundColor: Colors.BG_PRIMARY }]}>
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.7}>
          <Text style={styles.backChevron}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Top Risks & Tests</Text>
        {booted ? (
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>
              {wasCompleted ? `${step} / 2` : `${step + 1} / 3`}
            </Text>
          </View>
        ) : (
          <View style={styles.stepPillPlaceholder} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: Spacing.H_MARGIN,
          paddingTop: 14,
          paddingBottom: tabBarHeight + 20,
        }}
        showsVerticalScrollIndicator={false}
      >
        {booted && (
          <>
            <Text style={[styles.stepTitle, step === 1 && styles.stepTitleNoSubtitle]}>
              {titleFor(step)}
            </Text>
            {step === 0 ? (
              <Text style={styles.stepSubtitle}>
                {subtitleFor(0)}{' '}
                <Text
                  style={[
                    styles.personalizeLink,
                    step0NextDisabled && styles.personalizeLinkDisabled,
                  ]}
                  onPress={step0NextDisabled ? undefined : handleNext}
                  accessibilityRole="link"
                >
                  {'Personalize\u00A0→'}
                </Text>
              </Text>
            ) : subtitleFor(step) ? (
              <Text style={styles.stepSubtitle}>{subtitleFor(step)}</Text>
            ) : null}

            {step === 0 && renderStep0()}
            {step === 1 && renderStep1()}
            {step === 2 && renderStep2()}

            <StepFooter
              onBack={
                // Step 1 with a prior completion still shows Back — it pops
                // to the Hub rather than going to Step 0.
                step > 0 ? handlePrev : undefined
              }
              onNext={step < 2 ? handleNext : handleDone}
              nextLabel={
                step === 0 ? 'Personalize →' : step === 1 ? 'Next →' : 'Done'
              }
              nextDisabled={
                (step === 0 && step0NextDisabled) ||
                (step === 1 && step1NextDisabled)
              }
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.H_MARGIN,
    paddingBottom: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.BORDER_SUBTLE,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  backChevron: {
    color: Colors.TEXT_WHITE,
    fontSize: 30,
    lineHeight: 32,
    fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    color: Colors.TEXT_WHITE,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.PILL,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_DEFAULT,
    marginRight: -4,
  },
  stepPillText: { color: Colors.TEXT_SECONDARY, fontSize: 12, fontWeight: '600' },
  stepPillPlaceholder: {
    // Matches stepPill's outer size so the header title stays centered
    // during the ~1-frame boot read of AsyncStorage.
    width: 44,
    height: 22,
    marginRight: -4,
  },
  stepTitle: {
    color: Colors.TEXT_WHITE,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 6,
  },
  // When a step has no subtitle (e.g. Step 1), expand the title's bottom
  // margin to preserve the title-to-content gap that the subtitle would
  // otherwise contribute (line-height ~18 + subtitle marginBottom 16).
  stepTitleNoSubtitle: { marginBottom: 40 },
  stepSubtitle: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 16,
  },
  personalizeLink: { color: Colors.BLUE, fontWeight: '600' },
  personalizeLinkDisabled: { opacity: 0.4 },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 12,
  },
  stateText: { color: Colors.TEXT_SECONDARY, fontSize: 14, textAlign: 'center' },
  subtleText: {
    color: Colors.TEXT_TERTIARY,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  errorText: { color: '#f87171', fontSize: 14, textAlign: 'center' },
  emptyText: {
    color: Colors.TEXT_SECONDARY,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 40,
  },
  retryBtn: {
    backgroundColor: '#0e1f3a',
    borderWidth: 0.5,
    borderColor: Colors.BORDER_BLUE,
    borderRadius: Radii.PILL,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
  fallbackBanner: {
    backgroundColor: 'rgba(255,200,0,0.08)',
    borderWidth: 0.5,
    borderColor: 'rgba(255,200,0,0.2)',
    borderRadius: Radii.TILE,
    padding: 12,
    marginBottom: 12,
  },
  fallbackText: { color: '#e0b84a', fontSize: 12, lineHeight: 17 },
  expandBtn: {
    alignSelf: 'center',
    paddingVertical: 10,
    marginBottom: 8,
  },
  expandText: { color: Colors.BLUE, fontSize: 13, fontWeight: '600' },
});
