import { spawn } from 'node:child_process';

const address = `http://127.0.0.1:${Number(process.env.PORT || 5173)}`;
async function isRunning() {
  try {
    const response = await fetch(`${address}/api/health`, { signal: AbortSignal.timeout(1000) });
    return response.ok && (await response.json()).app === 'ryadom';
  } catch { return false; }
}
function openBrowser() {
  console.log(`Рядом: ${address}`);
  const browser = spawn('explorer.exe', [address], { stdio: 'ignore', windowsHide: true });
  browser.on('error', () => console.log(`Откройте ${address} в браузере.`)); browser.unref();
}
if (await isRunning()) {
  openBrowser();
} else {
  const child = spawn(process.execPath, ['server/dev.mjs'], { cwd: new URL('../', import.meta.url), stdio: 'inherit', windowsHide: true });
  let attempts = 0, checking = false;
  const timer = setInterval(async () => {
    if (checking) return; checking = true;
    try {
      if (await isRunning()) { clearInterval(timer); openBrowser(); }
      else if (++attempts >= 20) { clearInterval(timer); console.log(`Откройте ${address} после запуска сервера.`); }
    } finally { checking = false; }
  }, 500);
  child.on('error', error => { clearInterval(timer); console.error(error.message); process.exitCode = 1; });
  child.on('exit', code => { clearInterval(timer); process.exitCode = code || 0; });
  process.on('SIGINT', () => child.kill('SIGINT'));
}
