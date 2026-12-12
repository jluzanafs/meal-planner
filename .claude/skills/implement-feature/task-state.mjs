#!/usr/bin/env node
// Helper for the build skills (/feature-loop, /implement-feature, /fix-review, /open-pr, /progress).
// It reads docs/specs/product.md, the specs in docs/specs/features/, the plans in docs/plans/, the
// commit history, and .claude/project.json. It never edits product docs, specs, plans or code. It
// writes only its run counts (.claude/state/, git-ignored), the review inputs pr.diff and pr-info.md
// in docs/reviews/<branch>/ (review-prep), and commits (commit), only when a skill calls it for that.
//
// Usage (from the repo root):
//   node .claude/skills/implement-feature/task-state.mjs status                     setup checks, every feature's phase, what to run next
//   node .claude/skills/implement-feature/task-state.mjs next-feature [F<N>]        which feature to work on, and its phase
//   node .claude/skills/implement-feature/task-state.mjs next [F<N>.T<k>]           the next uncommitted task, in build order
//   node .claude/skills/implement-feature/task-state.mjs list F<N>                  every task of one feature's plan
//   node .claude/skills/implement-feature/task-state.mjs run-start F<N>.T<k>        count one developer-agent run
//   node .claude/skills/implement-feature/task-state.mjs clear F<N>.T<k>            forget a task's run count
//   node .claude/skills/implement-feature/task-state.mjs review-prep F<N> [target]  write pr.diff and pr-info.md for a local review
//   node .claude/skills/implement-feature/task-state.mjs commit <ID> [options] -- <path>...
//                                                    stage exactly those paths and commit them (see commit() below)
//
// Output is JSON on stdout. Exit codes: 0 = ok; 2 = refused (stop and report the "stop" text);
// 1 = error (bad input, git or plan files unreadable, unreadable state or config file).
// "status" never refuses: it reports problems in its "setup" list instead.
//
// A task is done when a commit reachable from HEAD names it: its subject starts with the ID
// ("F1.T2: ..."), or a line of its message does ("* F1.T2: ..." or "- 1a2b3c4 F1.T2: ..."). The second
// form is how a squash merge lists the commits it squashed, so a squash-merged feature still counts as built.
//
// Run counts live in .claude/state/implement-feature.json. A count resets when the task's plan file
// changes, so a clarified plan allows fresh runs; "clear" resets it by hand.
//
// .claude/project.json: commands.test is the unit test command. Every other non-empty command there
// (except install and ciInstall) is a named check; a task runs it when its Done-when cell contains the
// command text exactly. "limits" sets agentRunsPerTask (default 3), tasksPerRun (5) and fixRounds (2).

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const STATE_FILE =
  process.env.IMPLEMENT_FEATURE_STATE || path.join(ROOT, '.claude', 'state', 'implement-feature.json');
const CONFIG_FILE = path.join(ROOT, '.claude', 'project.json');
const PLANS_DIR = path.join(ROOT, 'docs', 'plans');
const SPECS_DIR = path.join(ROOT, 'docs', 'specs', 'features');
const PRODUCT_REL = 'docs/specs/product.md';
const PRODUCT_FILE = path.join(ROOT, 'docs', 'specs', 'product.md');
const FEATURE_ROW = /^\|\s*(F\d+)\s*\|\s*([^|]*?)\s*\|/;
const FEATURE_ID = /^F\d+$/;
const TASK_ID = /^F\d+\.T\d+$/;
const SUBJECT_ID = /^(F\d+\.T\d+)\b/;
const MESSAGE_LINE_ID = /^\s*(?:[*-]\s+)?(?:[0-9a-f]{7,40}\s+)?(F\d+\.T\d+):/;
const ROW = /^\|\s*\*\*(F\d+\.T\d+)\*\*/;
const STATUS_LINE = /_Status:\s*([A-Za-z]+)/;
const NOT_CHECKS = new Set(['install', 'ciInstall', 'test']);
const DEFAULT_LIMITS = Object.freeze({ agentRunsPerTask: 3, tasksPerRun: 5, fixRounds: 2 });
const HELPER = 'node .claude/skills/implement-feature/task-state.mjs';

class Exit extends Error {
  constructor(code, payload) {
    super(typeof payload === 'string' ? payload : 'exit');
    this.code = code;
    this.payload = payload;
  }
}
/** Error (exit 1): message on stderr. */
const error = (message) => new Exit(1, message);
/** Refusal (exit 2): JSON with a "stop" text on stdout. */
const refuse = (obj) => new Exit(2, obj);

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  switch (cmd) {
    case 'status':
      return status();
    case 'next-feature':
      return nextFeature(args[0]);
    case 'next':
      return next(args[0]);
    case 'list':
      return list(args[0]);
    case 'run-start':
      return runStart(args[0]);
    case 'clear':
      return clear(args[0]);
    case 'review-prep':
      return reviewPrep(args[0], args[1]);
    case 'commit':
      return commit(args);
    default:
      throw error(
        'usage: task-state.mjs status | next-feature [F<N>] | next [F<N>.T<k>] | list F<N> | ' +
          'run-start F<N>.T<k> | clear F<N>.T<k> | review-prep F<N> [target-branch] | commit <ID> [options] -- <path>...',
      );
  }
}

// ---------------------------------------------------------------------------------------------
// status: never refuses. Setup checks, every feature's phase, and the one thing to run next.
// ---------------------------------------------------------------------------------------------

function status() {
  const setup = [];
  const check = (ok, level, name, fix) => setup.push(ok ? { ok, level, check: name } : { ok, level, check: name, fix });

  const nodeMajor = Number(process.versions.node.split('.')[0]);
  check(
    nodeMajor >= 22,
    'error',
    `Node.js 22 or later (this is ${process.versions.node})`,
    'Install Node.js 22+ and put it first on PATH in the shell that runs the hooks (Git Bash on Windows). ' +
      '`which -a node` lists every copy in PATH order.',
  );

  const inRepo = tryGit(['rev-parse', '--is-inside-work-tree']) === 'true';
  const hasCommits = inRepo && tryGit(['rev-parse', '--verify', '--quiet', 'HEAD']) !== null;
  check(inRepo, 'error', 'Git repository', 'Run `git init` in the repository root.');
  if (inRepo) {
    check(hasCommits, 'error', 'At least one commit', 'Commit the base files on the base branch; progress is read from git history.');
    check(
      tryGit(['remote', 'get-url', 'origin']) !== null,
      'warn',
      'Remote "origin"',
      'Add the GitHub remote with `git remote add origin <url>`; /open-pr pushes there.',
    );
  }
  if (hasCommits) {
    check(
      !tryGit(['status', '--porcelain', '--untracked-files=no']),
      'warn',
      'No uncommitted changes to tracked files',
      'Commit them or set them aside; /feature-loop and /implement-feature refuse a dirty tree.',
    );
  }

  let config = null;
  try {
    config = readConfig({ requireTest: false });
    check(true, 'error', '.claude/project.json is valid');
    check(
      Boolean(config.test),
      'error',
      'commands.test is set in .claude/project.json',
      'Set the unit test command (/app-picker does it). The build phase refuses to start without it.',
    );
  } catch (err) {
    check(false, 'error', '.claude/project.json is valid', messageOf(err));
  }

  let product = null;
  try {
    product = inspectProduct();
  } catch (err) {
    check(false, 'error', `${PRODUCT_REL} is readable`, messageOf(err));
  }
  if (product) {
    const filled = product.exists && !product.template;
    check(filled, 'error', `${PRODUCT_REL} is filled in`, 'Run /app-picker.');
    if (filled) {
      check(
        product.status === 'Approved',
        'error',
        `${PRODUCT_REL} is Approved (it is ${product.status})`,
        'Approve it in /app-picker, or set _Status: Approved on line 3 once a person has approved it.',
      );
      check(product.features.length > 0, 'error', `${PRODUCT_REL} lists features`, 'Add | F1 | <name> | ... rows to its MVP scope table.');
    }
  }

  const claudeMd = readText(path.join(ROOT, 'CLAUDE.md'));
  check(
    claudeMd !== null && !claudeMd.includes('> **Template.**'),
    'warn',
    'CLAUDE.md is filled in',
    '/app-picker fills in the stack, layout and commands; the agents read it before they write code.',
  );
  const design = sectionText(path.join(ROOT, 'docs', 'rules', 'ui-standards.md'), /^##\s+Design system/i);
  if (design !== null) {
    check(
      !/^-\s*None yet\.?\s*$/m.test(design),
      'warn',
      'docs/rules/ui-standards.md names a design system',
      'Fill in its Design system section, or write "No user interface." there; the developer agent stops on UI tasks without it.',
    );
  }
  if (config) {
    const rules = readAllowRules();
    for (const [name, command] of [['test', config.test], ...config.checks.map((c) => [c.name, c.command])]) {
      if (!command) continue;
      check(
        isAllowed(command, rules),
        'warn',
        `commands.${name} runs without a permission prompt`,
        `Add "Bash(${command}:*)" to permissions.allow in .claude/settings.json, or every run asks.`,
      );
    }
  }
  check(
    fs.existsSync(path.join(ROOT, '.github', 'workflows', 'pr-checks.yml')),
    'warn',
    'CI workflow .github/workflows/pr-checks.yml',
    'Restore it from the base folder; it runs the tests and the AI review on each pull request.',
  );

  const current = inRepo ? tryGit(['branch', '--show-current']) || null : null;
  let features = [];
  if (product?.exists && !product.template && product.status === 'Approved' && hasCommits) {
    try {
      const plans = loadPlans(config || { checks: [] });
      const done = doneTasks();
      features = product.features
        .map((f) => describeFeature(f, plans, done))
        .map(({ feature, name, phase, branch, tasks, pending, problem }) => ({
          feature,
          name,
          phase,
          branch,
          tasks,
          pending,
          ...(problem ? { problem } : {}),
        }));
    } catch (err) {
      check(false, 'error', 'Specs, plans and git history are readable', messageOf(err));
    }
  }

  const errors = setup.filter((s) => !s.ok && s.level === 'error');
  const baseBranch = config?.baseBranch || 'main';
  return emit({
    ok: errors.length === 0,
    next: suggestNext({ product, errors, features, current, baseBranch, nodeOk: nodeMajor >= 22 }),
    currentBranch: current,
    baseBranch,
    product: product?.exists ? { name: product.name, status: product.template ? 'template' : product.status } : null,
    limits: config?.limits ?? DEFAULT_LIMITS,
    setup,
    features,
  });
}

function suggestNext({ product, errors, features, current, baseBranch, nodeOk }) {
  const first = (e) => `Fix the setup first: ${e.check}. ${e.fix}`;
  if (!nodeOk) return first(errors[0]);
  if (!product || !product.exists || product.template) {
    return 'Run /app-picker to choose the app; it writes product.md, CLAUDE.md and .claude/project.json.';
  }
  if (product.status !== 'Approved') {
    return 'Approve docs/specs/product.md: run /app-picker again, or set _Status: Approved on line 3 once a person has approved it.';
  }
  if (errors.length) return first(errors[0]);

  const fromBranch = (current || '').match(/^(F\d+)-/)?.[1];
  const mine = fromBranch && features.find((f) => f.feature === fromBranch);
  if (mine?.problem) return mine.problem;
  if (mine) {
    return mine.phase === 'built'
      ? `${mine.feature} is built on this branch. Run /feature-loop to review it and open or update its pull request.`
      : `Run /feature-loop to continue ${mine.feature} (${mine.name}) at its ${mine.phase} phase.`;
  }
  const upNext = features.find((f) => f.phase !== 'built');
  if (!upNext) return 'Every feature in product.md is built. Add features to product.md to keep going.';
  if (upNext.problem) return upNext.problem;
  const where = current && current !== baseBranch ? ` Switch to ${baseBranch} first (you are on ${current}).` : '';
  return `Run /feature-loop to start ${upNext.feature} (${upNext.name}) at its ${upNext.phase} phase.${where}`;
}

// ---------------------------------------------------------------------------------------------
// next-feature: which feature /feature-loop works on, and how far it has got.
// ---------------------------------------------------------------------------------------------

/**
 * With an argument, that feature. Without: the feature of the current branch (a branch named
 * F<N>-...), else the first feature in product.md's table order that is not built yet.
 * Phases: spec -> plan -> build -> built.
 */
function nextFeature(wanted) {
  if (wanted !== undefined && !FEATURE_ID.test(wanted)) throw error('usage: next-feature [F<N>]');
  const config = readConfig({ requireTest: false });
  const product = readProduct();
  const plans = loadPlans(config);
  const done = doneTasks();
  const current = currentBranch();
  const features = product.features.map((f) => describeFeature(f, plans, done));
  const overview = features.map(({ feature, name, phase }) => ({ feature, name, phase }));

  let chosen;
  let reason;
  if (wanted !== undefined) {
    chosen = features.find((f) => f.feature === wanted);
    reason = 'named in the arguments';
    if (!chosen) {
      throw refuse({
        stop: `${wanted} is not in the feature table of ${PRODUCT_REL}. Features: ${features.map((f) => f.feature).join(', ')}.`,
        features: overview,
      });
    }
  } else {
    const fromBranch = (current || '').match(/^(F\d+)-/)?.[1];
    chosen = fromBranch && features.find((f) => f.feature === fromBranch);
    reason = `the current branch is ${current}`;
    if (!chosen) {
      chosen = features.find((f) => f.phase !== 'built');
      reason = 'the first feature in product.md that is not built yet';
    }
    if (!chosen) {
      throw refuse({
        stop: `Every feature in ${PRODUCT_REL} has an Approved plan with all its tasks committed on this branch.`,
        features: overview,
      });
    }
  }
  if (chosen.problem) throw refuse({ ...chosen, stop: chosen.problem, features: overview });

  return emit({
    ...chosen,
    reason,
    product: product.rel,
    productName: product.name,
    currentBranch: current,
    baseBranch: config.baseBranch,
    branchExists: refExists(`refs/heads/${chosen.branch}`),
    testCommand: config.test || null,
    limits: config.limits,
    features: overview,
  });
}

function describeFeature({ feature, name }, plans, done) {
  const specs = findSpecs(feature);
  const ownPlans = plans.filter((p) => p.feature === feature);
  const spec = specs[0];
  const plan = ownPlans[0];
  const slug = spec?.slug ?? plan?.slug ?? kebab(name);
  const tasks = plan ? plan.tasks : [];
  const pending = tasks.filter((t) => !done.has(t.id)).map((t) => t.id);

  let phase;
  if (!spec || spec.status !== 'Approved' || spec.openQuestions > 0) phase = 'spec';
  else if (!plan || plan.status !== 'Approved') phase = 'plan';
  else if (tasks.length === 0 || pending.length > 0) phase = 'build';
  else phase = 'built';

  let problem = null;
  if (specs.length > 1) problem = `More than one spec for ${feature}: ${specs.map((s) => s.rel).join(', ')}. Keep one.`;
  else if (ownPlans.length > 1) problem = `More than one plan for ${feature}: ${ownPlans.map((p) => p.rel).join(', ')}. Keep one.`;
  else if (spec && plan && spec.slug !== plan.slug) problem = `${spec.rel} and ${plan.rel} have different names. Rename one to match.`;

  return {
    feature,
    name,
    slug,
    branch: `${feature}-${slug}`,
    phase,
    spec: spec?.rel ?? `docs/specs/features/${feature}-${slug}.md`,
    specExists: Boolean(spec),
    specStatus: spec?.status ?? null,
    specOpenQuestions: spec?.openQuestions ?? null,
    plan: plan?.rel ?? `docs/plans/${feature}-${slug}.md`,
    planExists: Boolean(plan),
    planStatus: plan?.status ?? null,
    tasks: tasks.length,
    pending,
    problem,
  };
}

/** product.md as it is, without refusing: { rel, exists, template, status, name, features }. */
function inspectProduct() {
  let text;
  try {
    text = fs.readFileSync(PRODUCT_FILE, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return { rel: PRODUCT_REL, exists: false, template: false, status: 'missing', name: '', features: [] };
    throw error(`cannot read ${PRODUCT_FILE}: ${err.message}`);
  }
  const lines = text.split(/\r?\n/);
  const seen = new Set();
  const features = [];
  for (const line of lines) {
    const m = line.match(FEATURE_ROW);
    if (!m || seen.has(m[1]) || !m[2] || m[2].startsWith('<')) continue;
    seen.add(m[1]);
    features.push({ feature: m[1], name: m[2].replace(/\*\*/g, '').trim() });
  }
  const name = (lines.find((l) => l.startsWith('# ')) || '').replace(/^#\s*/, '').replace(/\s+[—-]\s+Product Requirements\s*$/i, '');
  return {
    rel: PRODUCT_REL,
    exists: true,
    template: text.includes('<Product name>'),
    status: headerStatus(lines),
    name,
    features,
  };
}

/** product.md: refuses unless it exists, is filled in, is Approved, and lists features. */
function readProduct() {
  const product = inspectProduct();
  if (!product.exists) throw refuse({ stop: `${PRODUCT_REL} is missing. Run /app-picker first.` });
  if (product.template) throw refuse({ stop: `${PRODUCT_REL} is still the template. Run /app-picker first.` });
  if (product.status !== 'Approved') {
    throw refuse({
      stop: `${PRODUCT_REL} is "${product.status}", not Approved. Approve it in /app-picker, or set _Status: Approved on line 3 once a person has approved it.`,
    });
  }
  if (product.features.length === 0) {
    throw refuse({ stop: `${PRODUCT_REL} has no feature rows (| F1 | <name> | ...) in its MVP scope table.` });
  }
  return product;
}

function findSpecs(feature) {
  let names;
  try {
    names = fs.readdirSync(SPECS_DIR);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw error(`cannot read ${SPECS_DIR}: ${err.message}`);
  }
  return names
    .filter((n) => n.startsWith(`${feature}-`) && n.endsWith('.md'))
    .map((n) => {
      const lines = fs.readFileSync(path.join(SPECS_DIR, n), 'utf8').split(/\r?\n/);
      return {
        rel: `docs/specs/features/${n}`,
        slug: n.slice(feature.length + 1, -'.md'.length),
        status: headerStatus(lines),
        openQuestions: openQuestionCount(lines),
      };
    });
}

/** Unchecked items ("- [ ]") in the "## Open questions" section. */
function openQuestionCount(lines) {
  const start = lines.findIndex((l) => /^##\s+Open questions/i.test(l));
  if (start < 0) return 0;
  let count = 0;
  for (const line of lines.slice(start + 1)) {
    if (/^##?\s/.test(line)) break;
    if (/^\s*[-*]\s+\[ \]/.test(line)) count++;
  }
  return count;
}

// ---------------------------------------------------------------------------------------------
// next, list, run-start, clear: the tasks of the plans.
// ---------------------------------------------------------------------------------------------

function next(wanted) {
  if (wanted !== undefined && !TASK_ID.test(wanted)) throw error(`not a task ID: ${wanted}`);
  const config = readConfig();
  const done = doneTasks();
  const found = nextPending(loadPlans(config), done);
  if (found.stop) throw refuse({ stop: found.stop, next: found.next ?? null });

  const { plan, task } = found;
  if (wanted !== undefined && wanted !== task.id) {
    throw refuse({ stop: `The next uncommitted task is ${task.id}, not ${wanted}. Tasks run in order.`, next: task.id });
  }
  const max = config.limits.agentRunsPerTask;
  const runs = runsFor(readState(), task.id, plan.hash);
  return emit({
    task: task.id,
    feature: plan.feature,
    planTitle: plan.title,
    plan: plan.rel,
    spec: plan.spec,
    planHash: plan.hash,
    row: task.row,
    rawRow: task.raw,
    personReview: task.personReview,
    testCommand: config.test,
    extraChecks: task.extraChecks,
    runsUsed: runs,
    maxRuns: max,
    runsLeft: Math.max(0, max - runs),
    committed: [...done].filter((id) => id.startsWith(`${plan.feature}.`)).sort(byTaskNumber),
  });
}

/** Every task of one feature's plan, with its commit state. Refuses unless the plan can be run. */
function list(feature) {
  if (!feature || !FEATURE_ID.test(feature)) throw error('usage: list F<N>');
  const config = readConfig();
  const plan = runnablePlan(config, feature);
  const done = doneTasks();
  const tasks = plan.tasks.map((t) => ({
    id: t.id,
    committed: done.has(t.id),
    personReview: t.personReview,
    row: t.row,
    rawRow: t.raw,
    extraChecks: t.extraChecks,
  }));
  const pending = tasks.filter((t) => !t.committed).map((t) => t.id);
  const committed = tasks.filter((t) => t.committed).map((t) => t.id);
  const result = {
    feature,
    plan: plan.rel,
    planTitle: plan.title,
    status: plan.status,
    spec: plan.spec,
    testCommand: config.test,
    // Every distinct check the feature's tasks run: the unit tests first, then the named checks.
    checkCommands: distinct([config.test, ...tasks.flatMap((t) => t.extraChecks.map((c) => c.command))]),
    // What a review fix round may change: every task's files, plus each test folder.
    fixAllowedPaths: distinct([...tasks.flatMap((t) => t.row.files), ...config.testDirs.map((d) => `${d}/*`)]),
    testDirs: config.testDirs,
    limits: config.limits,
    personReviewTasks: tasks.filter((t) => t.personReview).map((t) => t.id),
    total: tasks.length,
    committed,
    pending,
    tasks,
  };

  const firstPending = tasks.findIndex((t) => !t.committed);
  const laterDone = firstPending < 0 ? [] : tasks.slice(firstPending + 1).filter((t) => t.committed);
  if (laterDone.length) {
    throw refuse({
      ...result,
      stop:
        `${tasks[firstPending].id} is not committed, but later tasks are: ${laterDone.map((t) => t.id).join(', ')}. ` +
        'Tasks run in table order. A person must decide how to go on.',
    });
  }
  return emit(result);
}

/** Counts one developer-agent run for the next uncommitted task of its feature's plan. */
function runStart(id) {
  if (!id || !TASK_ID.test(id)) throw error('usage: run-start F<N>.T<k>');
  const config = readConfig();
  const plan = runnablePlan(config, id.split('.')[0]);
  const done = doneTasks();
  const task = plan.tasks.find((t) => !done.has(t.id));
  if (!task) throw refuse({ refused: true, stop: `Every task in ${plan.rel} is committed. Nothing to run.` });
  if (task.id !== id) {
    throw refuse({ refused: true, stop: `The next uncommitted task in ${plan.rel} is ${task.id}, not ${id}. Tasks run in order.` });
  }
  const max = config.limits.agentRunsPerTask;
  const state = readState();
  const runs = runsFor(state, id, plan.hash);
  if (runs >= max) {
    throw refuse({
      refused: true,
      task: id,
      runsUsed: runs,
      maxRuns: max,
      stop:
        `${id} has used its ${max} developer-agent runs. Stop and report. Clarify the ${id} row in ${plan.rel} ` +
        `(the count resets when that file changes), or reset the count by hand with: ${HELPER} clear ${id}`,
    });
  }
  state[id] = { runs: runs + 1, planHash: plan.hash };
  writeState(state);
  return emit({ task: id, run: runs + 1, maxRuns: max, runsLeft: max - (runs + 1), row: task.row });
}

function clear(id) {
  if (!id || !TASK_ID.test(id)) throw error('usage: clear F<N>.T<k>');
  const state = readState();
  delete state[id];
  writeState(state);
  return emit({ cleared: id });
}

/** The one plan of a feature, refusing unless it is Approved, links its spec, and has tasks. */
function runnablePlan(config, feature) {
  const plans = loadPlans(config).filter((p) => p.feature === feature);
  if (plans.length === 0) {
    throw refuse({ stop: `No plan for ${feature} in docs/plans/ (expected docs/plans/${feature}-<slug>.md).` });
  }
  if (plans.length > 1) {
    throw refuse({ stop: `More than one plan for ${feature}: ${plans.map((p) => p.rel).join(', ')}. Keep one.` });
  }
  const [plan] = plans;
  const base = { feature, plan: plan.rel, planTitle: plan.title, status: plan.status, spec: plan.spec };
  if (plan.status !== 'Approved') {
    throw refuse({ ...base, stop: `${plan.rel} is "${plan.status}", not Approved. Approve it with /plan-feature ${feature} first.` });
  }
  if (!plan.spec) throw refuse({ ...base, stop: `${plan.rel} has no spec link in its header. Fix the plan first.` });
  if (plan.tasks.length === 0) throw refuse({ ...base, stop: `${plan.rel} has no task rows in its ## Tasks table.` });
  return plan;
}

/** The first task (in build order) with no commit. Returns { plan, task } or { stop, next }. */
function nextPending(plans, done) {
  if (plans.length === 0) return { stop: 'No plans in docs/plans/. Write and approve one with /plan-feature F<N> first.' };
  for (const plan of plans) {
    if (plan.status === 'Approved' && plan.tasks.length === 0) {
      return { stop: `${plan.feature} plan is Approved but has no task table in ${plan.rel}. Fix the plan first.` };
    }
    const task = plan.tasks.find((t) => !done.has(t.id));
    if (!task) continue;
    if (plan.status !== 'Approved') {
      return {
        stop: `${plan.feature} plan is "${plan.status}", not Approved (${plan.rel}). Approve it with /plan-feature ${plan.feature} before building.`,
        next: task.id,
      };
    }
    if (!plan.spec) return { stop: `${plan.rel} has no spec link in its header. Fix the plan first.` };
    return { plan, task };
  }
  return { stop: 'Every task in every plan has a commit. Nothing left to implement.' };
}

function loadPlans(config) {
  let names;
  try {
    names = fs.readdirSync(PLANS_DIR);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw error(`cannot read ${PLANS_DIR}: ${err.message}`);
  }
  return names
    .filter((f) => /^F\d+-.+\.md$/.test(f))
    .map((name) => parsePlan(name, config))
    .sort((a, b) => a.step - b.step || a.number - b.number);
}

function parsePlan(name, config) {
  const file = path.join(PLANS_DIR, name);
  const content = fs.readFileSync(file);
  const lines = content.toString('utf8').split(/\r?\n/);
  const header = lines.slice(0, 8).join('\n');
  const feature = name.match(/^(F\d+)/)[1];
  const specName = (header.match(/\(\.\.\/specs\/features\/([^)\s]+)\)/) || [])[1];
  return {
    file,
    rel: path.relative(ROOT, file).split(path.sep).join('/'),
    hash: crypto.createHash('sha256').update(content).digest('hex'),
    feature,
    slug: name.slice(feature.length + 1, -'.md'.length),
    number: Number(feature.slice(1)),
    title: (lines.find((l) => l.startsWith('# ')) || '').replace(/^#\s*/, ''),
    status: headerStatus(lines),
    step: Number((header.match(/Build order:\s*step\s*(\d+)/i) || [])[1] ?? 999),
    spec: specName ? `docs/specs/features/${specName}` : null,
    tasks: lines.filter((l) => ROW.test(l)).map((l) => parseRow(l, config)),
  };
}

/** Table columns: Task | Work | Files | Covers | Done when. */
function parseRow(line, config) {
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  const [taskCell = '', work = '', files = '', covers = '', doneWhen = ''] = cells;
  const id = line.match(ROW)[1];
  return {
    id,
    raw: line,
    personReview: /\[Person review\]/i.test(taskCell),
    row: {
      work,
      files: [...files.matchAll(/`([^`]+)`/g)].map((m) => m[1]),
      covers,
      doneWhen,
    },
    extraChecks: config.checks.filter((c) => doneWhen.includes(c.command)),
  };
}

// ---------------------------------------------------------------------------------------------
// review-prep: the inputs for the reviewer agent, written the same way every time.
// ---------------------------------------------------------------------------------------------

/**
 * Writes docs/reviews/<branch>/pr.diff (the branch against origin/<target>, else the local
 * <target>, without docs/reviews/) and pr-info.md, after renaming an earlier review.md to
 * review-<n>.md. Refuses on a detached HEAD, a missing target, or an empty diff.
 */
function reviewPrep(feature, targetArg) {
  if (!feature || !FEATURE_ID.test(feature)) throw error('usage: review-prep F<N> [target-branch]');
  const config = readConfig();
  const plan = runnablePlan(config, feature);
  const name = inspectProduct().features.find((f) => f.feature === feature)?.name || plan.title;
  const branch = currentBranch();
  if (!branch) throw refuse({ stop: 'HEAD is detached. Switch to the feature branch, then run /feature-loop again.' });
  const target = targetArg || config.baseBranch;
  if (branch === target) throw refuse({ stop: `You are on ${target}, the target branch. Switch to the feature branch first.` });

  let fetched = false;
  if (tryGit(['remote', 'get-url', 'origin']) !== null) {
    fetched = tryGit(['fetch', 'origin', target, '--quiet'], { timeout: 60_000 }) !== null;
  }
  const base = refExists(`refs/remotes/origin/${target}`) ? `origin/${target}` : refExists(`refs/heads/${target}`) ? target : null;
  if (!base) {
    throw refuse({ stop: `Neither origin/${target} nor ${target} exists. Name the target branch: /feature-loop ${feature} <target-branch>.` });
  }

  const diff = git(['diff', `${base}...HEAD`, '--', '.', ':(exclude)docs/reviews'], { raw: true });
  if (!diff.trim()) {
    throw refuse({ stop: `There are no changes between ${base} and HEAD outside docs/reviews/. Nothing to review.`, base });
  }
  const files = git(['diff', '--name-only', `${base}...HEAD`, '--', '.', ':(exclude)docs/reviews']).split('\n').filter(Boolean);
  const commits = git(['log', '--format=- %h %s', `${base}..HEAD`]);

  const reviewDir = `docs/reviews/${branch}`;
  const dir = path.join(ROOT, ...reviewDir.split('/'));
  fs.mkdirSync(dir, { recursive: true });
  let rotated = null;
  if (fs.existsSync(path.join(dir, 'review.md'))) {
    const numbers = fs
      .readdirSync(dir)
      .map((n) => n.match(/^review-(\d+)\.md$/))
      .filter(Boolean)
      .map((m) => Number(m[1]));
    const n = (numbers.length ? Math.max(...numbers) : 0) + 1;
    fs.renameSync(path.join(dir, 'review.md'), path.join(dir, `review-${n}.md`));
    rotated = `${reviewDir}/review-${n}.md`;
  }
  fs.writeFileSync(path.join(dir, 'pr.diff'), diff.endsWith('\n') ? diff : `${diff}\n`);
  const info = [
    `# Local review: ${feature}`,
    '',
    `- Title: ${feature}: ${name}`,
    `- Base: ${target}`,
    `- Head: ${branch}`,
    '- Head files: . (the working tree is the branch head)',
    '- URL: none (local review before the pull request is opened)',
    '',
    '## Description',
    '',
    `Feature ${feature}, ${name}. Plan: ${plan.rel}. Spec: ${plan.spec}.`,
    '',
    '## Commits',
    '',
    commits || '(none)',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'pr-info.md'), info);

  return emit({
    feature,
    branch,
    target,
    base,
    fetched,
    reviewDir,
    diff: `${reviewDir}/pr.diff`,
    prInfo: `${reviewDir}/pr-info.md`,
    review: `${reviewDir}/review.md`,
    rotated,
    changedFiles: files.length,
    diffLines: diff.split('\n').length,
  });
}

// ---------------------------------------------------------------------------------------------
// commit: stage exactly the named paths and commit them with a message built the same way every time.
// ---------------------------------------------------------------------------------------------

const COMMIT_USAGE =
  'usage: commit F<N>.T<k> --tests "<final line of the test run>" [--summary "<text>"] [--dry-run] -- <path>...\n' +
  '       commit F<N> --subject "<text>" [--fixed "<file:line (category)>"]... [--line "<text>"]... [--tests "<text>"] [--dry-run] -- <path>...';
const SUBJECT_MAX = 72;

/**
 * A task commit (F<N>.T<k>): the task must be the next uncommitted one in its plan, every path must be
 * in the task's Files cell, the subject is "<ID>: <summary>" (the Work cell's first sentence unless
 * --summary is given), the body is "Covers: <Covers cell>" and "Tests: <--tests>", and a successful
 * commit drops the task's run count.
 *
 * A feature commit (F<N>): spec, plan, review fixes and review files. The subject is "F<N>: <--subject>";
 * each --fixed becomes a "- <text>" line under "Fixes:", then each --line, then "Tests: <--tests>".
 *
 * Both end with commitTrailer from .claude/project.json. Only files with changes under the paths are
 * staged; a path that names a folder stages the files in it that git does not ignore. Refuses (exit 2)
 * when other files are already staged, when the paths hold no changes, or when the subject is over 72
 * characters. --dry-run checks everything and prints the message without staging or committing.
 * A failed commit (for example a pre-commit hook) exits 1 and leaves the files staged.
 */
function commit(args) {
  const opts = parseCommitArgs(args);
  const config = readConfig({ requireTest: false });
  const isTask = TASK_ID.test(opts.id);
  if (!isTask && !FEATURE_ID.test(opts.id)) throw error(`not a feature or task ID: ${opts.id}\n${COMMIT_USAGE}`);

  let subject;
  const body = [];
  let task = null;
  if (isTask) {
    if (!opts.tests) throw error(`a task commit needs --tests "<final line of the test run>".\n${COMMIT_USAGE}`);
    if (opts.subject || opts.fixed.length || opts.lines.length) {
      throw error(`a task commit takes only --tests, --summary and --dry-run; its message comes from the plan row.\n${COMMIT_USAGE}`);
    }
    const plan = runnablePlan(config, opts.id.split('.')[0]);
    const done = doneTasks();
    task = plan.tasks.find((t) => !done.has(t.id));
    if (!task || task.id !== opts.id) {
      throw refuse({
        stop: task
          ? `The next uncommitted task in ${plan.rel} is ${task.id}, not ${opts.id}. Tasks are committed in order.`
          : `Every task in ${plan.rel} is committed already.`,
      });
    }
    const outside = opts.paths.filter((p) => !covered(p, task.row.files));
    if (outside.length) {
      throw refuse({
        stop: `Not in the Files cell of ${opts.id}: ${outside.join(', ')}. A task commit holds only its own files; a person decides about the others.`,
        files: task.row.files,
      });
    }
    const prefix = `${opts.id}: `;
    const summary = opts.summary ? plain(opts.summary) : shorten(firstSentence(plain(task.row.work)), SUBJECT_MAX - prefix.length);
    if (!summary) throw error(`${opts.id} has an empty Work cell; pass --summary "<text>".`);
    subject = prefix + summary;
    const covers = plain(task.row.covers);
    if (covers) body.push(`Covers: ${covers}`);
    body.push(testsLine(opts.tests));
  } else {
    if (!opts.subject) throw error(`a feature commit needs --subject "<text>".\n${COMMIT_USAGE}`);
    if (opts.summary) throw error(`--summary is for task commits; a feature commit uses --subject.\n${COMMIT_USAGE}`);
    const text = plain(opts.subject).replace(new RegExp(`^${opts.id}:\\s*`), '');
    if (!text) throw error('--subject is empty.');
    subject = `${opts.id}: ${text}`;
    if (opts.fixed.length) body.push('Fixes:', ...opts.fixed.map((f) => `- ${plain(f)}`));
    body.push(...opts.lines.map(plain).filter(Boolean));
    if (opts.tests) body.push(testsLine(opts.tests));
  }

  if (subject.length > SUBJECT_MAX) {
    throw refuse({ stop: `The subject is ${subject.length} characters: "${subject}". Keep it to ${SUBJECT_MAX}: shorten --summary or --subject.` });
  }
  const taskLine = body.find((line) => MESSAGE_LINE_ID.test(line));
  if (taskLine) throw error(`A body line must not start with a task ID, because that marks the task as done: "${taskLine}".`);
  const trailer = config.commitTrailer ? ['', config.commitTrailer] : [];
  const message = [subject, ...(body.length ? ['', ...body] : []), ...trailer].join('\n') + '\n';

  const stray = stagedFiles().filter((f) => !covered(f, opts.paths));
  if (stray.length) {
    throw refuse({
      stop: `Already staged but not in the paths: ${stray.join(', ')}. A person must unstage them (git restore --staged <path>) first.`,
      staged: stray,
    });
  }
  const files = changedFiles(opts.paths);
  if (files.length === 0) throw refuse({ stop: `Nothing to commit: ${opts.paths.join(', ')} have no changes.` });
  if (task) {
    const outside = files.filter((f) => !covered(f, task.row.files));
    if (outside.length) {
      throw refuse({ stop: `These changed files are under the paths but not in the Files cell of ${opts.id}: ${outside.join(', ')}. Name the files one by one.` });
    }
  }
  const unchanged = opts.paths.filter((p) => !files.some((f) => covered(f, [p])));
  if (opts.dryRun) return emit({ dryRun: true, id: opts.id, subject, message, files, unchanged });

  git(['add', '--', ...files]);
  const staged = stagedFiles();
  const extra = staged.filter((f) => !covered(f, opts.paths));
  if (extra.length) {
    throw refuse({ stop: `After git add, files outside the paths are staged: ${extra.join(', ')}. Nothing was committed; a person must look.`, staged });
  }
  try {
    execFileSync('git', ['commit', '-F', '-'], { cwd: ROOT, input: message, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (err) {
    const detail = String(err.stderr || err.stdout || err.message).trim();
    throw error(
      `git commit failed, so nothing was committed. These files stay staged: ${staged.join(', ')}. ` +
        `Show this to the person; do not retry with other flags.\n${detail}`,
    );
  }
  if (task) {
    const state = readState();
    if (state[task.id]) {
      delete state[task.id];
      writeState(state);
    }
  }
  return emit({ commit: git(['rev-parse', '--short', 'HEAD']), id: opts.id, subject, message, files: staged, unchanged });
}

function parseCommitArgs(args) {
  const [id, ...rest] = args;
  if (!id || id.startsWith('-')) throw error(COMMIT_USAGE);
  const opts = { id, tests: '', summary: '', subject: '', fixed: [], lines: [], dryRun: false, paths: [] };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    const value = () => {
      const v = rest[++i];
      if (v === undefined || v === '--') throw error(`${arg} needs a value.\n${COMMIT_USAGE}`);
      return v;
    };
    if (arg === '--') {
      opts.paths = rest.slice(i + 1);
      break;
    } else if (arg === '--tests') opts.tests = value();
    else if (arg === '--summary') opts.summary = value();
    else if (arg === '--subject') opts.subject = value();
    else if (arg === '--fixed') opts.fixed.push(value());
    else if (arg === '--line') opts.lines.push(value());
    else if (arg === '--dry-run') opts.dryRun = true;
    else throw error(`unknown argument: ${arg}\n${COMMIT_USAGE}`);
  }
  opts.paths = distinct(opts.paths.map((p) => p.trim().replace(/\\/g, '/').replace(/^(\.\/)+/, '')));
  if (opts.paths.length === 0) throw error(`name the paths to commit after --.\n${COMMIT_USAGE}`);
  const bad = opts.paths.find((p) => p === '.' || p.startsWith('/') || /^[A-Za-z]:/.test(p) || p.split('/').includes('..'));
  if (bad) throw error(`paths must be relative to the repository root and name files or folders inside it: ${bad}`);
  return opts;
}

/** Whether a repo-relative file is one of the paths: equal to one, inside a folder one names, or under a "prefix*" one. */
function covered(file, paths) {
  return paths.some((p) => {
    if (p.endsWith('*')) return file.startsWith(p.slice(0, -1));
    const folder = p.replace(/\/+$/, '');
    return file === folder || file.startsWith(`${folder}/`);
  });
}

function stagedFiles() {
  return git(['diff', '--cached', '--name-only', '-z'], { raw: true }).split('\0').filter(Boolean);
}

/** Changed, deleted and untracked (not ignored) files under the paths. */
function changedFiles(paths) {
  const entries = git(['status', '--porcelain', '-z', '--untracked-files=all', '--', ...paths], { raw: true }).split('\0');
  const files = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.length < 4) continue;
    files.push(entry.slice(3));
    if (entry[0] === 'R' || entry[0] === 'C') i++; // a rename or copy is followed by its original path
  }
  return distinct(files);
}

/** One line of plain text: no bold, no backticks, no line breaks. */
function plain(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "Tests: <result>", without doubling a "Tests:" the runner's own summary line starts with (Jest's does). */
function testsLine(text) {
  return `Tests: ${plain(text).replace(/^tests?\s*:?\s*/i, '')}`;
}

function firstSentence(text) {
  const m = text.match(/^(.+?[.!?])(\s|$)/);
  return (m ? m[1] : text).replace(/[.!?]+$/, '').trim();
}

/** Cut at a word boundary so the text fits in max characters. */
function shorten(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(' ');
  return (space > max / 2 ? cut.slice(0, space) : text.slice(0, max)).replace(/[\s,;:(–—-]+$/, '');
}

// ---------------------------------------------------------------------------------------------
// Config, git, state and small helpers.
// ---------------------------------------------------------------------------------------------

/** .claude/project.json. Refuses when the unit test command is not set, unless requireTest is false. */
function readConfig({ requireTest = true } = {}) {
  let text;
  try {
    text = fs.readFileSync(CONFIG_FILE, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw refuse({ stop: '.claude/project.json is missing. Create it with at least commands.test (see README).' });
    }
    throw error(`cannot read ${CONFIG_FILE}: ${err.message}`);
  }
  let config;
  try {
    config = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw error(`${CONFIG_FILE} is not valid JSON. Fix it, then retry.`);
  }
  const commands = config && typeof config.commands === 'object' && config.commands ? config.commands : {};
  const test = str(commands.test);
  if (!test && requireTest) {
    throw refuse({ stop: 'commands.test is empty in .claude/project.json. Set the unit test command before building tasks.' });
  }
  const checks = Object.entries(commands)
    .filter(([name, command]) => !NOT_CHECKS.has(name) && str(command))
    .map(([name, command]) => ({ name, command: str(command) }));
  const testDirs = (Array.isArray(config.testDirs) ? config.testDirs : [])
    .map((d) => str(d).replace(/\\/g, '/').replace(/\/+$/, ''))
    .filter(Boolean);
  return {
    test,
    checks,
    testDirs,
    baseBranch: str(config.baseBranch) || 'main',
    limits: readLimits(config.limits),
    commitTrailer: str(config.commitTrailer),
  };
}

function readLimits(raw) {
  const given = raw && typeof raw === 'object' ? raw : {};
  const limits = {};
  for (const [key, fallback] of Object.entries(DEFAULT_LIMITS)) {
    const value = given[key];
    if (value === undefined || value === null) limits[key] = fallback;
    else if (Number.isInteger(value) && value > 0) limits[key] = value;
    else throw error(`limits.${key} in .claude/project.json must be a whole number above 0 (it is ${JSON.stringify(value)}).`);
  }
  return limits;
}

/** Task IDs named by a commit reachable from HEAD: in its subject, or on a line of its message. */
function doneTasks() {
  let log;
  try {
    log = git(['log', '--format=%B%x00'], { raw: true });
  } catch {
    throw error('git log failed. Run this from the repository root, in a repository with commits.');
  }
  const done = new Set();
  for (const message of log.split('\0')) {
    const lines = message.replace(/^\s+/, '').split(/\r?\n/);
    const subject = (lines[0] || '').match(SUBJECT_ID);
    if (subject) done.add(subject[1]);
    for (const line of lines.slice(1)) {
      const listed = line.match(MESSAGE_LINE_ID);
      if (listed) done.add(listed[1]);
    }
  }
  return done;
}

function currentBranch() {
  return tryGit(['branch', '--show-current']) || null;
}

function refExists(ref) {
  return tryGit(['rev-parse', '--verify', '--quiet', ref]) !== null;
}

function git(args, { raw = false, timeout } = {}) {
  const out = execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 256 * 1024 * 1024,
    ...(timeout ? { timeout } : {}),
  });
  return raw ? out : out.trim();
}

/** git, or null when it fails (not a repo, unknown ref, no remote, offline, ...). */
function tryGit(args, options) {
  try {
    return git(args, options);
  } catch {
    return null;
  }
}

function readState() {
  let text;
  try {
    text = fs.readFileSync(STATE_FILE, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw error(`cannot read ${STATE_FILE}: ${err.message}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    // Fail closed: a silent reset would give extra agent runs.
    throw error(`${STATE_FILE} is not valid JSON. Fix it or delete it, then retry.`);
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');
}

function runsFor(state, id, planHash) {
  const entry = state[id];
  return entry && entry.planHash === planHash ? entry.runs : 0;
}

/** Permission allow rules from .claude/settings.json and .claude/settings.local.json. */
function readAllowRules() {
  const rules = [];
  for (const name of ['settings.json', 'settings.local.json']) {
    const text = readText(path.join(ROOT, '.claude', name));
    if (text === null) continue;
    try {
      const allow = JSON.parse(text.replace(/^﻿/, ''))?.permissions?.allow;
      if (Array.isArray(allow)) rules.push(...allow.filter((r) => typeof r === 'string'));
    } catch {
      // An unreadable settings file allows nothing; Claude Code reports it itself.
    }
  }
  return rules;
}

/** Whether a Bash allow rule (exact, "prefix:*" or "prefix *") covers the command. */
function isAllowed(command, rules) {
  return rules.some((rule) => {
    const m = rule.match(/^Bash\(([\s\S]*)\)$/);
    if (!m) return false;
    const pattern = m[1].trim();
    if (pattern.endsWith(':*')) return command.startsWith(pattern.slice(0, -2));
    if (pattern.endsWith('*')) return command.startsWith(pattern.slice(0, -1).trimEnd());
    return command === pattern;
  });
}

/** A "## Heading" section's text, without HTML comments, or null if the file or heading is missing. */
function sectionText(file, heading) {
  const text = readText(file);
  if (text === null) return null;
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) return null;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line)) break;
    body.push(line);
  }
  return body.join('\n').replace(/<!--[\s\S]*?-->/g, '').trim();
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function headerStatus(lines) {
  return (lines.slice(0, 8).join('\n').match(STATUS_LINE) || [])[1] || 'unknown';
}

function kebab(text) {
  return String(text)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function byTaskNumber(a, b) {
  return Number(a.split('.T')[1]) - Number(b.split('.T')[1]);
}

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function distinct(values) {
  return [...new Set(values.filter(Boolean))];
}

function messageOf(err) {
  if (err instanceof Exit) return typeof err.payload === 'string' ? err.payload : err.payload?.stop || String(err.message);
  return String(err?.message || err);
}

function emit(obj, code = 0) {
  process.stdout.write(JSON.stringify(obj, null, 2) + '\n');
  process.exitCode = code;
}

try {
  main();
} catch (err) {
  if (!(err instanceof Exit)) {
    process.stderr.write(`${err?.stack || err}\n`);
    process.exitCode = 1;
  } else if (err.code === 2) {
    emit(err.payload, 2);
  } else {
    process.stderr.write(`${err.payload}\n`);
    process.exitCode = err.code;
  }
}
