import { useState } from 'react';
import { Text, View } from 'react-native';

import { NavRow } from '@/ui/nav-row';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type MoreRowProps = {
  label: string;
  // One paragraph each, shown under the row once it is open.
  texts: readonly string[];
};

// A row of a RowGroup for what is good to know and not needed to use the screen. It opens under
// itself, and is closed each time the screen opens.
export function MoreRow({ label, texts }: MoreRowProps) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <NavRow label={label} expanded={open} onPress={() => setOpen((before) => !before)} />
      {open && (
        <View style={styles.texts}>
          {texts.map((text) => (
            <Text key={text} style={styles.text}>
              {text}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  texts: {
    gap: spacing.m,
    paddingBottom: spacing.l,
  },
  text: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
}));
