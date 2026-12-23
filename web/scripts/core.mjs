// The songs and models are shared with the Android and Apple apps, so they live one folder up.
import { cpSync, rmSync } from 'node:fs';
rmSync('public/core', { recursive: true, force: true });
cpSync('../core', 'public/core', { recursive: true, filter: (path) => !/[\\/]art$/.test(path) });
