#!/usr/bin/env node
/**
 * Claude Code "Stop" hook — runs when Claude thinks it is done.
 *
 * There is no test suite in this repo, so the "tests" that must pass before
 * Claude may finish are: (1) the React-Compiler `!.` landmine check,
 * (2) TypeScript (`tsc --noEmit`), (3) ESLint on the files that changed.
 *
 * If something fails it exits with code 2 and writes the problem to stderr;
 * Claude Code then hands the message back to Claude, which has to fix it.
 * Does nothing when no source file changed, or when dependencies are not
 * installed (so it never blocks on a fresh clone).
 *
 * Works on Windows, macOS and Linux (plain Node, no bash).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd()
const SOURCE = /\.(ts|tsx|js|jsx|mjs)$/
const MAX_LINES = 40

function readStdin() {
  try {
    return JSON.parse(readFileSync(0, 'utf8') || '{}')
  } catch {
    return {}
  }
}

function run(cmd, args) {
  return spawnSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32', // npx is a .cmd on Windows
    timeout: 240_000,
    maxBuffer: 20 * 1024 * 1024,
  })
}

function tail(text) {
  const lines = text.trim().split('\n')
  return lines.length > MAX_LINES
    ? [...lines.slice(0, MAX_LINES), `… (+${lines.length - MAX_LINES} more lines)`].join('\n')
    : lines.join('\n')
}

function fail(title, body) {
  process.stderr.write(`${title}\n${tail(body)}\nFix this before finishing.\n`)
  process.exit(2)
}

// Already continuing because of this hook once → never loop forever.
if (readStdin().stop_hook_active) process.exit(0)

if (!existsSync(resolve(root, 'node_modules'))) process.exit(0)

// Changed or new source files (staged, unstaged, untracked), not deleted ones.
const status = run('git', ['status', '--porcelain', '--untracked-files=all'])
if (status.status !== 0) process.exit(0)

const changed = status.stdout
  .split('\n')
  .filter((l) => l.length > 3 && !/^\s*D|^.D/.test(l.slice(0, 2)))
  .map((l) => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop())
  .filter((f) => SOURCE.test(f) && existsSync(resolve(root, f)))

if (changed.length === 0) process.exit(0)

// 1) React Compiler landmine: `value!.prop` in components crashes at render
//    (the app has no error.tsx, so users see a blank white screen).
//    Read the value once into a local with `?? null` instead.
const bang = []
for (const f of changed.filter((f) => /\.tsx$/.test(f) && /^(app|components)\//.test(f))) {
  readFileSync(resolve(root, f), 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (/[\w)\]]!\.[A-Za-z_]/.test(line.replace(/\/\/.*$/, ''))) {
        bang.push(`${f}:${i + 1}: ${line.trim()}`)
      }
    })
}
if (bang.length) {
  fail(
    'Found `!.` non-null assertions in a component. React Compiler mis-compiles them and the page crashes.',
    bang.join('\n'),
  )
}

// 2) Type check the whole project, but only block on errors in files that
//    changed. next.config.ts sets typescript.ignoreBuildErrors, and a few
//    older errors already exist in untouched files — those must not make
//    Claude unable to ever finish.
const tsc = run('npx', ['--no-install', 'tsc', '--noEmit'])
if (tsc.status !== 0) {
  const changedSet = new Set(changed.map((f) => f.replace(/\\/g, '/')))
  const mine = []
  let keep = false
  for (const line of `${tsc.stdout}${tsc.stderr}`.split('\n')) {
    const m = line.match(/^(.+?)\(\d+,\d+\): error /)
    if (m) keep = changedSet.has(m[1].replace(/\\/g, '/'))
    else if (!/^\s/.test(line)) keep = false // unrelated non-indented line
    if (keep) mine.push(line)
  }
  if (mine.length) fail('TypeScript errors in files you changed (npx tsc --noEmit):', mine.join('\n'))
}

// 3) Lint only what changed (errors fail; warnings do not).
const lint = run('npx', ['--no-install', 'eslint', ...changed])
if (lint.status !== 0) {
  fail('ESLint errors in changed files:', `${lint.stdout}${lint.stderr}`)
}

process.exit(0)
