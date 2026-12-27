import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { inSupportWindow, type LapseRecord } from '@/domain/lapse';
import type { Timestamp } from '@/domain/time';
import { useClock } from '@/features/clock/clock-context';
import { DailyQuote } from '@/features/home/daily-quote';
import { SupportLine } from '@/features/home/lapse-lines';

type QuotePlaceProps = {
  // Whether the quote fits: the support line shows in any case.
  shown: boolean;
  start: Timestamp;
  latestLapse: LapseRecord | null;
  onQuoteLayout: (event: LayoutChangeEvent) => void;
};

// Under the wave: the quote of the day, or the support line in the hours after a lapse, which is
// then read without scrolling.
export function QuotePlace({ shown, start, latestLapse, onQuoteLayout }: QuotePlaceProps) {
  const supports = useClock((now) => inSupportWindow(latestLapse, now));
  return (
    <>
      {supports && <SupportLine />}
      <QuoteSlot shown={shown && !supports} onLayout={onQuoteLayout}>
        <DailyQuote start={start} />
      </QuoteSlot>
    </>
  );
}

type QuoteSlotProps = { shown: boolean; onLayout: (event: LayoutChangeEvent) => void };

// A hidden quote stays laid out off the flow, so its height follows the quote of the day: a
// longer quote, or one with an author, gets the room it needs before it shows again.
function QuoteSlot({ shown, onLayout, children }: PropsWithChildren<QuoteSlotProps>) {
  return (
    <View
      onLayout={onLayout}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!shown}
      style={shown ? undefined : styles.offstage}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Out of the flow, unseen and unreachable, at the width the quote would have.
  offstage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    opacity: 0,
    pointerEvents: 'none',
  },
});
