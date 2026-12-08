// robot360 <command> [...] - one entry point for the Robot360 scripts (the .cmd launchers keep working).
//   robot360 log [--check] [...]     pose logger: robot position 10x a second into the session (read-only)
//   robot360 new <name>              new session folder
//   robot360 process [session] [...] process a session into viewer\ and qa\report.html
//   robot360 view [--session <name>] serve a session's viewer
//   robot360 las <pcd|map|session> [out] full-detail LAS export of a map's point cloud
//   robot360 view --site <site>      serve a site: every run of it, compare at stops, issues across runs, run reports
//   robot360 site build|list [site]  (re)build a site from the sessions whose session.json names it
//   robot360 bim import <model.ifc> --site <s> --floor <f>   design model (IFC) for BIM compare in the viewer
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const COMMANDS = {
  log: 'pose-logger.mjs',
  new: 'new-session.mjs',
  process: 'process-session.mjs',
  view: join('viewer-template', 'serve.mjs'),
  las: 'pcd-to-las.mjs',
  site: 'site.mjs',
  bim: 'bim.mjs',
};
if (process.argv[2] === 'view' && process.argv.includes('--site')) COMMANDS.view = join('site-viewer', 'serve.mjs');
const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || !COMMANDS[cmd]) {
  console.log(`robot360 <command>
  log [--check]        robot pose logger for route runs (read-only); --check = 2-minute robot check
  new <name>           make a new session folder
  process [session]    process a session (--redo all|stitch,transcode,front,body,calib,cloud, --stitch 4k|8k|studio, --no-wait)
  view [--session x]   open a session's viewer
  las <pcd|map|session> [out.las]   point cloud at full detail as LAS (CloudCompare)
  view --site <site>   open a site: runs by start time, floors, compare, issues, reports
  site build [site]    rebuild a site from its sessions (site list: show sites)
  bim import <model.ifc> --site <s> --floor <f>   design model for BIM compare (bim info: how it is placed)`);
  process.exitCode = cmd ? 1 : 0;
} else {
  const script = join(HERE, COMMANDS[cmd]);
  process.argv = [process.argv[0], script, ...rest];
  await import(pathToFileURL(script).href);
}
