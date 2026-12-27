import { scaledType } from './scaled-type';

it('grows the letter spacing and the line with the letters', () => {
  const type = { fontFamily: 'A', fontSize: 40, lineHeight: 48, letterSpacing: -2 };
  expect(scaledType(type, 1.5)).toEqual({
    fontFamily: 'A',
    fontSize: 60,
    lineHeight: 72,
    letterSpacing: -3,
  });
});

it('adds nothing that the type does not set', () => {
  expect(scaledType({ fontSize: 20 }, 2)).toEqual({ fontSize: 40 });
});
