const pug = require('pug');
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const moment = require('moment');
function findChrome() {
  const envCandidates = [
    process.env.CHROME_BIN,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    process.env.GOOGLE_CHROME_BIN,
  ];
  for (const candidate of envCandidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  const macPath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(macPath)) return macPath;
  const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'];
  for (const name of names) {
    try {
      const resolved = execFileSync('which', [name], { encoding: 'utf8' }).trim();
      if (resolved && fs.existsSync(resolved)) return resolved;
    } catch {
      // ignore
    }
  }
  return null;
}
const { listAllSettings, loadSettings } = require('@/middlewares/settings');
const { getData } = require('@/middlewares/serverData');
const useLanguage = require('@/locale/useLanguage');
const { useMoney, useDate } = require('@/settings');

const pugFiles = ['invoice', 'offer', 'quote', 'payment'];

require('dotenv').config({ path: path.join(__dirname, '..', '..', '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '..', '.env.local') });

module.exports.generatePdf = async (
  modelName: string,
  info: { filename?: string; format?: string; targetLocation: string } = {
    filename: 'pdf_file',
    format: 'A5',
    targetLocation: '',
  },
  result: unknown,
  callback?: () => void
) => {
  try {
    const { targetLocation } = info;
    console.log('generatePdf start', targetLocation, new Date().toISOString());

    // if PDF already exists, then delete it and create a new PDF
    if (fs.existsSync(targetLocation)) {
      fs.unlinkSync(targetLocation);
    }

    // render pdf html

    if (pugFiles.includes(modelName.toLowerCase())) {
      // Compile Pug template

      const settings = await loadSettings();
      const selectedLang = settings['idurar_app_language'];
      const translate = useLanguage({ selectedLang });

      const {
        currency_symbol,
        currency_position,
        decimal_sep,
        thousand_sep,
        cent_precision,
        zero_format,
      } = settings;

      const { moneyFormatter } = useMoney({
        settings: {
          currency_symbol,
          currency_position,
          decimal_sep,
          thousand_sep,
          cent_precision,
          zero_format,
        },
      });
      const { dateFormat } = useDate({ settings });

      settings.public_server_file = process.env.PUBLIC_SERVER_FILE;

      // Support both legacy local paths and absolute img402 (or other) URLs
      if (settings.company_logo && !/^https?:\/\//i.test(settings.company_logo)) {
        settings.company_logo = settings.public_server_file + settings.company_logo;
      }

      const htmlContent = pug.renderFile(path.join(__dirname, '../../pdf', modelName + '.pug'), {
        model: result,
        settings,
        translate,
        dateFormat,
        moneyFormatter,
        moment: moment,
      });

      const absoluteTarget = path.resolve(targetLocation);
      const absoluteHtml = absoluteTarget.replace(/\.pdf$/i, '.html');
      fs.mkdirSync(path.dirname(absoluteTarget), { recursive: true });
      fs.writeFileSync(absoluteHtml, htmlContent, 'utf8');

      const chrome = findChrome();
      if (!chrome) {
        throw new Error('No Chrome/Chromium binary found for PDF generation.');
      }

      const userDataDir = path.join(require('os').tmpdir(), 'idurar-chrome-profile');
      fs.mkdirSync(userDataDir, { recursive: true });
      const args = [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        `--user-data-dir=${userDataDir}`,
        '--no-pdf-header-footer',
        `--print-to-pdf=${absoluteTarget}`,
        `file://${absoluteHtml}`,
      ];

      await new Promise<void>((resolve, reject) => {
        const child = spawn(chrome, args, { stdio: 'ignore' });
        const timer = setTimeout(() => {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
          resolve();
        }, 30000);

        child.on('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        child.on('error', (error: unknown) => {
          clearTimeout(timer);
          reject(error);
        });
      });

      if (!fs.existsSync(absoluteTarget)) {
        throw new Error('PDF file was not generated.');
      }

      try {
        fs.unlinkSync(absoluteHtml);
      } catch {
        // ignore cleanup errors
      }

      if (callback) callback();
    }
  } catch (error: unknown) {
    throw new Error(String(error));
  }
};

export {};
