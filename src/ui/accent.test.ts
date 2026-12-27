import { accentedText, plainText } from './accent';

it('splits a text around its marked part', () => {
  expect(accentedText('Laisse passer <i>la vague.</i>')).toEqual({
    before: 'Laisse passer ',
    accent: 'la vague.',
    after: '',
  });
  expect(accentedText('Let <i>the wave</i> pass.')).toEqual({
    before: 'Let ',
    accent: 'the wave',
    after: ' pass.',
  });
});

it('leaves a text without marks, or with wrong ones, as it is', () => {
  for (const text of ['Journal', 'Open <i>only', '<i></i>', '<i>a</i> and <i>b</i>', '']) {
    expect(accentedText(text)).toEqual({ before: text, accent: '', after: '' });
  }
});

it('gives the plain sentence', () => {
  expect(plainText('Let <i>the wave</i> pass.')).toBe('Let the wave pass.');
  expect(plainText('Journal')).toBe('Journal');
});
