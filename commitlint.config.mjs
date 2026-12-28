// Trailers that name whoever or whatever helped write a commit, such as Co-authored-by. Signed-off-by
// is the only one of that kind allowed.
// They are found indented, after a bullet or with a space before the colon too. A sentence can hold
// "generated with", or "session:" at the start of a wrapped line: these two are refused where a
// trailer or a signature has them, with a capital or at the start of a paragraph.
const forbiddenPatterns = [
  /^[^\p{L}\n]*(?!signed-off-by\s*:)[a-z]+(-[a-z]+)*-by\s*:/imu,
  /^([a-z]+-)+session:/im,
  /^Session:/m,
  /\n\nsession:/i,
  /^[^\p{L}\n]*Generated with/mu,
  /\n\n[^\p{L}\n]*generated with/iu,
];
const emoji = /\p{Extended_Pictographic}/u;

const noForbiddenContent = ({ raw }) => {
  const message = raw ?? '';
  const match = forbiddenPatterns.find((pattern) => pattern.test(message));
  if (match) {
    return [false, `message must not contain "${message.match(match)[0].trim()}"`];
  }
  if (emoji.test(message)) {
    return [false, 'message must not contain emojis'];
  }
  return [true];
};

// Dependabot bodies embed upstream release notes, with long lines and emojis we do not control.
const isDependabotCommit = (message) => message.includes('Signed-off-by: dependabot[bot]');

// Grouped Dependabot titles ("... in the github-actions group across 1 directory") exceed 100 characters.
const isDependabotHeader = (message) => /^chore\(deps(-dev)?\): bump /.test(message);

export default {
  extends: ['@commitlint/config-conventional'],
  ignores: [isDependabotCommit, isDependabotHeader],
  plugins: [{ rules: { 'no-forbidden-content': noForbiddenContent } }],
  rules: {
    'no-forbidden-content': [2, 'always'],
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'refactor', 'test', 'chore', 'ci', 'build', 'perf', 'security'],
    ],
    'header-max-length': [2, 'always', 100],
  },
};
