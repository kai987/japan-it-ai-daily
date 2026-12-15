import { cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import { reportStudyOrder } from './scripts/report-study-order.mjs';

const verifiedInlineScripts = [
  "'sha256-Fy4Jj/MNW5fKhEX/U+HrnIZZL84Ngeq+w6YdWcwYHQE='", // initial theme
  "'sha256-kr+CsDwD9BRdN2U0/hd4egGkPWdwpMfpsuniI6IEuRs='", // default locale redirect (zh-rendered page)
  "'sha256-roooHlTUkWkiyqXOcqIddVcJllGrKU6XVZtzsqk513I='", // default locale redirect (ja-rendered page)
  "'sha256-NgF0ulOKuwYtbm1O82saYlAqPjWhJcOO3KUQh0Kav4c='", // theme/menu/TOC
  "'sha256-772VVZKuu8keoACuPl9AQOMhOo+x/J240SH9AUpOa4k='", // interview deep links
  "'sha256-GCoSn7zakHhIDak12g1Y5A93bTnh9dmH11x2vUR8zio='", // daily page enhancements
  "'sha256-bQBCnhdTnm9gfu3c4DhoRG+s+a5f7j+mjI68EWA53j4='", // unified report speech enhancer
];

const configuredAudioBase = process.env.PUBLIC_AUDIO_BASE_URL?.trim() || '';
let externalAudioOrigin = '';

if (configuredAudioBase) {
  let audioUrl;
  try {
    audioUrl = new URL(configuredAudioBase);
  } catch {
    throw new Error('PUBLIC_AUDIO_BASE_URL must be a valid HTTPS URL');
  }

  if (audioUrl.protocol !== 'https:') {
    throw new Error('PUBLIC_AUDIO_BASE_URL must use HTTPS');
  }

  externalAudioOrigin = audioUrl.origin;
}

export default defineConfig({
  site: 'https://kai987.github.io',
  base: '/japan-it-ai-daily/',
  trailingSlash: 'always',
  // In CDN builds the browser fixtures read recordings directly from public/.
  // Avoid copying the entire MP3 archive into each temporary Pages build.
  integrations: externalAudioOrigin ? [{
    name: 'cdn-public-assets',
    hooks: {
      'astro:build:setup'({ updateConfig }) {
        updateConfig({ environments: { client: { build: { copyPublicDir: false } } } });
      },
      async 'astro:build:generated'({ dir }) {
        const assets = fileURLToPath(new URL('./public/', import.meta.url));
        await cp(assets, dir, {
          recursive: true,
          force: false,
          filter: path => !/^audio\/.*\.mp3$/i.test(path.slice(assets.length).replaceAll('\\', '/')),
        });
      },
    },
  }] : [],
  vite: {
    // Keep the linked CommonJS build dependency on Node's module loader.
    environments: {
      astro: { resolve: { external: ['picomatch'] } },
      ssr: { resolve: { external: ['picomatch'] } },
    },
  },
  security: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-src 'none'",
        "form-action 'none'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        `media-src 'self' https://kai-jlpt-readings.kai987.workers.dev https://n1-audio-r2.kai987.workers.dev https://pub-7561025e67be4103ac4bafb331864381.r2.dev${externalAudioOrigin ? ` ${externalAudioOrigin}` : ''}`,
        "connect-src 'self' https://kai987.github.io",
        "worker-src 'none'",
        "manifest-src 'self'",
        'upgrade-insecure-requests'
      ],
      scriptDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          ...verifiedInlineScripts.map((resource) => ({ resource, kind: 'element' })),
          { resource: "'none'", kind: 'attribute' }
        ]
      },
      styleDirective: {
        resources: [
          { resource: "'self'", kind: 'element' },
          { resource: "'unsafe-inline'", kind: 'attribute' }
        ]
      }
    }
  },
  markdown: {
    processor: satteri({ hastPlugins: [reportStudyOrder] }),
    syntaxHighlight: {
      type: 'prism',
      excludeLangs: ['mermaid', 'math']
    }
  }
});
