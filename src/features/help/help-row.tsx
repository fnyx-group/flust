import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { HelpAction, HelpEntry } from '@/domain/help-resources';
import {
  actionHint,
  entryDetail,
  entryName,
  spokenAction,
  spokenByHand,
  textRowLabel,
} from '@/features/help/labels';
import { NUMBER_COLUMN, rowLayout } from '@/features/help/row-layout';
import { MessageIcon, PhoneIcon } from '@/ui/icons';
import { Pressable } from '@/ui/pressable';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type HelpRowsProps = {
  entry: HelpEntry;
  onOpen: (entry: HelpEntry, action: HelpAction) => void;
  failure: string | null;
};

// One entry of a help list: its first action is the row with the number, the name and the detail;
// a second action, such as a text message, gets a short row of its own under it. A
// failure to open shows right under the entry that was tapped, where the eye already is.
export function HelpRows({ entry, onOpen, failure }: HelpRowsProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { width, fontScale } = useWindowDimensions();
  const layout = rowLayout({ number: entry.display, name: entryName(t, entry), width, fontScale });
  const stacked = layout === 'stacked';
  const inline = layout === 'inline';
  // Its spaces are ordinary ones: a number too long for its line wraps between two groups, while
  // no-break spaces would make it break inside one.
  const number = (
    <Text style={[styles.number, inline && styles.numberColumn, stacked && styles.fill]}>
      {entry.display}
    </Text>
  );
  const [first, ...others] = entry.actions;
  const content = (
    <>
      {inline && number}
      {stacked && (
        <View style={styles.numberLine}>
          {number}
          {first !== undefined && <ActionIcon action={first} />}
        </View>
      )}
      <View style={[styles.texts, !stacked && styles.fill]}>
        {!inline && !stacked && number}
        <Text style={styles.name}>{entryName(t, entry)}</Text>
        <Text style={styles.detail}>{entryDetail(t, entry)}</Text>
      </View>
      {!stacked && first !== undefined && <ActionIcon action={first} />}
    </>
  );
  const row = [styles.row, stacked ? styles.stacked : styles.inline];
  // A number to dial by hand is a text, not a button that would do nothing.
  if (first === undefined) {
    return (
      <View accessible accessibilityLabel={spokenByHand(t, entry)} style={row}>
        {content}
      </View>
    );
  }
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spokenAction(t, entry, first)}
        accessibilityHint={actionHint(t, first)}
        onPress={() => onOpen(entry, first)}
        style={({ pressed }) => [row, pressed && styles.pressed]}
      >
        {content}
      </Pressable>
      {others.map((action) => (
        <OtherActionRow
          key={action}
          label={textRowLabel(t, entry)}
          accessibilityLabel={spokenAction(t, entry, action)}
          accessibilityHint={actionHint(t, action)}
          onPress={() => onOpen(entry, action)}
        />
      ))}
      {failure !== null && <HelpFailure message={failure} />}
    </View>
  );
}

type OtherActionRowProps = {
  label: string;
  accessibilityLabel: string;
  accessibilityHint: string;
  onPress: () => void;
};

// The other way to reach the same service or the same person, short, under the first one.
export function OtherActionRow({ label, onPress, ...spoken }: OtherActionRowProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      {...spoken}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.inline, styles.other, pressed && styles.pressed]}
    >
      <Text style={styles.otherLabel}>{label}</Text>
    </Pressable>
  );
}

type PersonActionRowProps = {
  name: string;
  detail: string;
  action: HelpAction;
  accessibilityHint: string;
  onPress: () => void;
};

// The row of someone the person knows: as the ones of the services, without a number.
export function PersonActionRow({
  name,
  detail,
  action,
  accessibilityHint,
  onPress,
}: PersonActionRowProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, detail].join('. ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, styles.inline, pressed && styles.pressed]}
    >
      <View style={[styles.texts, styles.fill]}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <ActionIcon action={action} />
    </Pressable>
  );
}

// A call or a message, as the filled round button at the end of the row. The whole row is the
// button: this shows what it does.
function ActionIcon({ action }: { action: HelpAction }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const Icon = action === 'call' ? PhoneIcon : MessageIcon;
  return (
    <View style={styles.action}>
      <Icon color={colors.background} />
    </View>
  );
}

// The number or the address to use by hand, under the row that could not open.
export function HelpFailure({ message }: { message: string }) {
  const styles = useStyles();
  return (
    <Text accessibilityRole="alert" style={styles.failure}>
      {message}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    minHeight: sizes.row,
    gap: spacing.rowGap,
    paddingVertical: spacing.rowVertical,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stacked: {
    gap: spacing.xs,
  },
  numberLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
  },
  other: {
    minHeight: sizes.textButton,
    paddingTop: 0,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  texts: {
    gap: spacing.xxs,
  },
  // Flexing only in a row: in a stacked column with no height, it could squash the text.
  fill: {
    flex: 1,
  },
  name: {
    ...typography.row,
    color: colors.text,
  },
  detail: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  number: {
    ...typography.helpNumber,
    color: colors.text,
  },
  // The numbers of a card line up, and a short one leaves the same room as a long one.
  numberColumn: {
    minWidth: NUMBER_COLUMN,
  },
  action: {
    width: sizes.callButton,
    height: sizes.callButton,
    borderRadius: sizes.callButton / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.calm,
  },
  otherLabel: {
    ...typography.row,
    color: colors.textSecondary,
  },
  failure: {
    ...typography.paragraphSmall,
    color: colors.text,
    paddingBottom: spacing.rowVertical,
  },
}));
