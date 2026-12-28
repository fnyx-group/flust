import { useNavigation } from 'expo-router';
import { act } from 'expo-router/testing-library';
import { useEffect, type ComponentType } from 'react';

let back: () => void = () => undefined;

// The system's back, by its button or its gesture, asks the screen's own navigation: a test wraps the
// screen, then calls it.
export function withSystemBack(Screen: ComponentType) {
  return function WithSystemBack() {
    const navigation = useNavigation();
    useEffect(() => {
      back = () => navigation.goBack();
    }, [navigation]);
    return <Screen />;
  };
}

export const systemBack = () => act(async () => back());
