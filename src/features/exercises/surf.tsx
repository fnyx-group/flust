import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import { FIRST_RATING, HIGHEST_RATING, RIDE_MINUTES, SENTENCE_SECONDS } from '@/domain/urge-rating';
import { ExerciseFrame } from '@/features/exercises/exercise-frame';
import { surfResult, surfSentences } from '@/features/exercises/labels';
import { RideWave } from '@/features/exercises/ride-wave';
import { useInView } from '@/features/shared/use-motion';
import { Button } from '@/ui/button';
import { useIgnoreLateTaps } from '@/ui/late-taps';
import { NumberSlider } from '@/ui/number-slider';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type Step = 'before' | 'riding' | 'after' | 'result';

// "Surfer l'envie": a number, the wave, a number again. The two numbers live here and nowhere else:
// they are not stored, and leaving the exercise forgets them
// (docs/decisions/0074-more-ways-through-an-urge.md).
export function Surf() {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>('before');
  const [before, setBefore] = useState(FIRST_RATING);
  const [after, setAfter] = useState(FIRST_RATING);
  const riding = step === 'riding';
  const sentences = surfSentences(t);
  const { goesOn, onHold } = useGoesOn(riding);
  const { sentence, heard } = useSentences(riding, goesOn, sentences);
  const styles = useStyles();
  useIgnoreLateTaps(step);

  const result = surfResult(t, before, after);
  const texts = {
    before: [t('emergency.exercises.surf.before'), t('emergency.exercises.surf.beforeText')],
    riding: [sentence, t('emergency.exercises.surf.follow')],
    after: [t('emergency.exercises.surf.after'), t('emergency.exercises.surf.afterText')],
    result: [result.title, result.text],
  } as const;
  const [title, text] = texts[step];

  // The second number starts from the first one: it moves only if something has.
  const ride = () => {
    setAfter(before);
    setStep('riding');
  };
  const again = () => {
    setBefore(after);
    setStep('before');
  };
  const actions = {
    before: [t('emergency.exercises.surf.ride'), ride],
    riding: [t('emergency.exercises.surf.enough'), () => setStep('after')],
    after: [t('emergency.exercises.surf.see'), () => setStep('result')],
    result: [t('emergency.exercises.surf.again'), again],
  } as const;
  const [action, act] = actions[step];

  return (
    <ExerciseFrame
      title={title}
      rule={text}
      quiet={riding && heard}
      titles={sentences}
      place={step}
    >
      <RideWave
        rating={step === 'before' || riding ? before : after}
        ridden={riding}
        life={riding ? (goesOn ? 'goes on' : 'rests') : 'alone'}
        onHold={onHold}
        label={t('emergency.exercises.surf.wave')}
      />
      {step === 'before' && <Rating value={before} onChange={setBefore} />}
      {step === 'after' && <Rating value={after} onChange={setAfter} />}
      <View style={styles.action}>
        <Button variant="pill" label={action} onPress={act} />
      </View>
    </ExerciseFrame>
  );
}

// Whether the wave and the sentences go by. They stop together a while after the last touch, until
// another touch, a return to the screen or another ride.
function useGoesOn(on: boolean) {
  const inView = useInView();
  const [held, setHeld] = useState(false);
  const [over, setOver] = useState(false);
  const seen = on && inView;
  const [wasSeen, setWasSeen] = useState(seen);
  if (seen !== wasSeen) {
    setWasSeen(seen);
    setHeld(false);
    setOver(false);
  }
  useEffect(() => {
    if (!seen || held || over) return;
    const timer = setTimeout(() => setOver(true), RIDE_MINUTES * MS_PER_MINUTE);
    return () => clearTimeout(timer);
  }, [held, over, seen]);
  return {
    goesOn: seen && !over,
    onHold: (now: boolean) => {
      setHeld(now);
      setOver(false);
    },
  };
}

// The sentences go by one after the other, then from the first again, while `goesOn`.
// `heard` once they have all gone by: a screen reader does not say them twice.
function useSentences(on: boolean, goesOn: boolean, sentences: readonly string[]) {
  const [gone, setGone] = useState(0);
  const [wasOn, setWasOn] = useState(on);
  if (on !== wasOn) {
    setWasOn(on);
    setGone(0);
  }
  useEffect(() => {
    if (!goesOn) return;
    const timer = setInterval(
      () => setGone((count) => count + 1),
      SENTENCE_SECONDS * MS_PER_SECOND,
    );
    return () => clearInterval(timer);
  }, [goesOn]);
  return {
    sentence: sentences[gone % sentences.length] ?? '',
    heard: gone >= sentences.length,
  };
}

type RatingProps = { value: number; onChange: (value: number) => void };

function Rating({ value, onChange }: RatingProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        maxFontSizeMultiplier={maxFontScale.exerciseNumber}
        style={styles.number}
      >
        {value}
      </Text>
      <NumberSlider
        label={t('emergency.exercises.surf.slider')}
        value={value}
        most={HIGHEST_RATING}
        spokenValue={t('emergency.exercises.surf.value', { value })}
        ends={[t('emergency.exercises.surf.least'), t('emergency.exercises.surf.most')]}
        onChange={onChange}
        testID="rating"
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  number: {
    ...typography.countdownNumber,
    textAlign: 'center',
    color: colors.text,
  },
  action: {
    alignItems: 'center',
    marginTop: spacing.m,
  },
}));
