#!/usr/bin/env node
// Blocks shell commands this project's rules forbid, for the Bash and PowerShell tools alike.
//
// Runs as a PreToolUse hook before every Bash or PowerShell call: the main conversation's and every
// agent's. The deny list in .claude/settings.json matches a command by its start only, and only for
// the Bash tool. This hook also catches the same commands with options in front (`git -C . reset`),
// inside a chain (`cd app && git reset --hard`), and in PowerShell (`Invoke-WebRequest`, `type .env`).
//
// It blocks:
//   git reset, checkout, restore, stash, clean, rebase, merge, filter-branch, commit --amend,
//   a forcing or deleting push, switch --discard-changes/--force/-C, branch -D/--force;
//   gh pr merge, gh repo delete; curl, wget and their PowerShell forms; npm/pnpm/yarn publish;
//   any command that names a .env file (.env.example, .env.sample and .env.template are fine).
// Text inside heredocs and quoted strings (commit messages, PR bodies) is not read as commands.
//
// A blocked call exits 2, and the reason goes to Claude, which must report it rather than work
// around it. Anything else, including an error in this hook, lets the call through (the deny list
// still applies). Turn it off with GUARD_COMMANDS_OFF=1 in the environment Claude Code starts with.
//
// Try it by hand:  echo '{"tool_name":"Bash","tool_input":{"command":"git -C . reset --hard"}}' | node .claude/hooks/guard-commands.mjs

const GIT_BLOCKED = new Map([
  ['reset', 'it can throw away commits and changes'],
  ['checkout', 'it can overwrite files; create a branch with git switch -c'],
  ['restore', 'it throws away changes'],
  ['stash', 'it hides changes from the working tree'],
  ['clean', 'it deletes untracked files'],
  ['rebase', 'it rewrites history'],
  ['merge', 'a person merges, through the pull request'],
  ['filter-branch', 'it rewrites history'],
  ['filter-repo', 'it rewrites history'],
]);
const GIT_OPTIONS_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path', '--config-env']);
const NETWORK = new Set(['curl', 'wget', 'invoke-webrequest', 'invoke-restmethod', 'iwr', 'irm', 'start-bitstransfer']);
const PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn']);
const ENV_FILE = /(^|[\\/=:])\.env($|\.)/i;
const ENV_EXAMPLE = /\.env\.(example|sample|template)$/i;

async function main() {
  const input = await readStdinJson(); // always drain stdin, even when turned off
  if (process.env.GUARD_COMMANDS_OFF === '1') return;
  if (input.tool_name !== 'Bash' && input.tool_name !== 'PowerShell') return;
  const command = input.tool_input?.command;
  if (typeof command !== 'string' || !command.trim()) return;

  const reason = verdict(command);
  if (!reason) return;
  process.stderr.write(
    `Blocked by .claude/hooks/guard-commands.mjs: ${reason}. This project's rules forbid it. ` +
      'Do not work around it: stop and tell the person what you needed and why.\n',
  );
  process.exitCode = 2;
}

/** The reason to block the command, or null to let it through. */
function verdict(command) {
  for (const tokens of segments(stripHeredocs(command))) {
    const reason = checkSegment(tokens);
    if (reason) return reason;
  }
  return null;
}

function checkSegment(tokens) {
  for (const { text } of tokens) {
    if (ENV_FILE.test(text) && !ENV_EXAMPLE.test(text)) return `it names a .env file (${text}); secrets stay with the person`;
  }
  for (let i = 0; i < tokens.length; i++) {
    // A quoted word is an argument (a message, a body), unless it starts the command: `& "C:\...\git.exe" reset`.
    if (tokens[i].quoted && i > 0) continue;
    const word = commandName(tokens[i].text);
    const rest = tokens.slice(i + 1).map((t) => t.text);
    if (NETWORK.has(word)) return `${tokens[i].text} sends or downloads data, which this project blocks`;
    if (word === 'git') {
      const reason = checkGit(rest);
      if (reason) return reason;
    }
    if (word === 'gh') {
      const [area, action] = rest.map((a) => a.toLowerCase());
      if (area === 'pr' && action === 'merge') return 'gh pr merge: a person reviews and merges every pull request';
      if (area === 'repo' && action === 'delete') return 'gh repo delete is for a person';
    }
    if (PACKAGE_MANAGERS.has(word) && (rest[0] || '').toLowerCase() === 'publish') return `${word} publish is for a person`;
  }
  return null;
}

function checkGit(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) i += GIT_OPTIONS_WITH_VALUE.has(args[i]) ? 2 : 1;
  const sub = (args[i] || '').toLowerCase();
  const rest = args.slice(i + 1);
  if (GIT_BLOCKED.has(sub)) return `git ${sub} is not allowed here: ${GIT_BLOCKED.get(sub)}`;
  if (sub === 'commit' && rest.includes('--amend')) return 'git commit --amend rewrites a commit; make a new commit instead';
  if (sub === 'push') {
    const bad = rest.find(
      (a) =>
        /^--(force|force-with-lease|force-if-includes|mirror|delete|prune)(=|$)/.test(a) ||
        (/^-[A-Za-z]+$/.test(a) && /[fd]/.test(a)) ||
        (!a.startsWith('-') && /^[+:]/.test(a)),
    );
    if (bad) return `git push ${bad} forces or deletes on the remote; only a plain push is allowed`;
  }
  if (sub === 'switch' && rest.some((a) => /^(--discard-changes|--force|-f|-C|--force-create)$/.test(a))) {
    return 'git switch with --discard-changes, --force or -C can throw away work';
  }
  if (sub === 'branch' && rest.some((a) => /^(-D|-f|--force|-M|-C)$/.test(a))) {
    return 'forcing a branch move, rename or deletion is for a person';
  }
  return null;
}

/** "C:\Program Files\Git\cmd\git.exe" -> "git"; "Invoke-WebRequest" -> "invoke-webrequest". */
function commandName(text) {
  return text
    .replace(/^.*[\\/]/, '')
    .toLowerCase()
    .replace(/\.(exe|cmd|bat|ps1)$/, '');
}

/** Drops the bodies of bash heredocs (<<'EOF' ... EOF) and PowerShell here-strings (@' ... '@). */
function stripHeredocs(command) {
  const out = [];
  let endsAt = null;
  for (const line of command.split(/\r?\n/)) {
    if (endsAt) {
      if (endsAt.test(line)) endsAt = null;
      continue;
    }
    out.push(line);
    const heredoc = line.match(/<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/);
    if (heredoc) endsAt = new RegExp(`^\\s*${heredoc[2]}\\s*$`);
    else if (/@(['"])\s*$/.test(line)) endsAt = /^\s*['"]@/;
  }
  return out.join('\n');
}

/**
 * Splits a command into simple commands (at newlines, ; & | && || ( ) { } and backticks) and each
 * into words. Quotes group a word and mark it quoted. Backslashes stay literal, so Windows paths survive.
 */
function segments(command) {
  const result = [];
  let words = [];
  let word = '';
  let quoted = false;
  let started = false;
  const endWord = () => {
    if (started) words.push({ text: word, quoted });
    word = '';
    quoted = false;
    started = false;
  };
  const endSegment = () => {
    endWord();
    if (words.length) result.push(words);
    words = [];
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < command.length && command[j] !== c) {
        if (c === '"' && command[j] === '\\' && command[j + 1] === '"') j++;
        word += command[j];
        j++;
      }
      quoted = true;
      started = true;
      i = j;
    } else if (c === '\n') {
      endSegment();
    } else if (/\s/.test(c)) {
      endWord();
    } else if (';&|(){}`'.includes(c)) {
      endSegment();
    } else {
      word += c;
      started = true;
    }
  }
  endSegment();
  return result;
}

function readStdinJson() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => (data += chunk));
    process.stdin.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'));
      } catch {
        resolve({});
      }
    });
  });
}

main().catch(() => {});
