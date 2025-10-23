/* eslint-disable antfu/no-top-level-await */
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import { join, resolve } from 'node:path'
import * as p from '@clack/prompts'
import open from 'open'
import c from 'picocolors'
import { x } from 'tinyexec'

interface Project {
  name: string
  path: string
  pkg: any
}

async function readPackageJson(path: string): Promise<any> {
  return JSON.parse(await fs.readFile(join(path, 'package.json'), 'utf-8'))
}

function isPublic(project: any): boolean {
  return !project.private && !!project.version
}

async function getPnpmProjects(): Promise<Project[]> {
  interface RawProject {
    name: string
    path: string
    version: string
    private: boolean
    dependencies: Record<string, string>
    devDependencies: Record<string, string>
  }

  const result = await x('pnpm', ['recursive', 'ls', '--json'])
  const raw = (JSON.parse(result.stdout) as RawProject[]).filter(isPublic)

  return Promise.all(raw.filter(project => project.name).map(async (project) => {
    const pkg = await readPackageJson(project.path)
    return { name: project.name, path: project.path, pkg }
  }))
}

async function getYarnProjects(): Promise<Project[]> {
  interface RawProject {
    name: string
    location: string
  }

  const result = await x('yarn', ['workspaces', 'list', '--json'])
  const raw = result.stdout.split('\n').filter(Boolean).map(line => JSON.parse(line) as RawProject)

  const projects = await Promise.all(raw.filter(project => project.name).map(async (project) => {
    const pkg = await readPackageJson(project.location)
    return { name: project.name, path: resolve(project.location), pkg }
  }))

  return projects.filter(project => isPublic(project.pkg))
}

const projects: Project[] = existsSync('yarn.lock') ? await getYarnProjects() : await getPnpmProjects()

p.note(
  projects.map(project => c.reset(c.green(`${project.name}`))).join('\n'),
  c.cyan(`${projects.length} projects found`),
)

const confirm = await p.confirm({
  message: 'Enter to open all packages\' npm pages in browser, are you sure?',
  initialValue: false,
})

if (confirm) {
  for (const project of projects) {
    open(`https://npmjs.com/package/${project.pkg.name}/access`)
  }
}
