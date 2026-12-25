import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import sharp from 'sharp';

const DRY_RUN = process.argv.includes('--dry-run');
const ROOT_DIR = resolve('.');
const PUBLIC_DIR = resolve(ROOT_DIR, 'public');
const IMAGES_DIR = resolve(PUBLIC_DIR, 'images');
const POSTS_DIR = resolve(ROOT_DIR, 'src/content/posts');
const SRC_DIR = resolve(ROOT_DIR, 'src');

const CONVERTIBLE_EXTS = new Set(['.png', '.jpg', '.jpeg']);
const TEXT_SCAN_EXTS = new Set([
  '.md', '.mdx', '.astro', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.json', '.css', '.scss', '.html', '.xml', '.svg', '.txt', '.yaml', '.yml',
]);

const WEBP_QUALITY = 84;
const WEBP_EFFORT = 5;
const MAX_WIDTH = 1920;

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

function toPublicUrlPath(absPath) {
  const rel = relative(PUBLIC_DIR, absPath).split(sep).join('/');
  return `/${rel}`;
}

function directoryTotalBytes(dir) {
  return walkFiles(dir).reduce((sum, file) => sum + statSync(file).size, 0);
}

function splitUrlPathAndSuffix(rawUrl) {
  const idx = rawUrl.search(/[?#]/);
  if (idx === -1) return [rawUrl, ''];
  return [rawUrl.slice(0, idx), rawUrl.slice(idx)];
}

function replaceExtensionToWebp(rawPath) {
  const ext = extname(rawPath);
  if (!CONVERTIBLE_EXTS.has(ext.toLowerCase())) return rawPath;
  return `${rawPath.slice(0, -ext.length)}.webp`;
}

function rewritePostReferences(content, convertedUrlSet) {
  let replacements = 0;

  const rewriteUrl = (rawUrl) => {
    const [rawPath, suffix] = splitUrlPathAndSuffix(rawUrl);
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      return rawUrl;
    }
    if (!convertedUrlSet.has(decoded)) return rawUrl;
    const nextPath = replaceExtensionToWebp(rawPath);
    if (nextPath === rawPath) return rawUrl;
    replacements += 1;
    return `${nextPath}${suffix}`;
  };

  // 1. Markdown links/images: ]( /images/... ) or ]( /images/... "title" )
  let updated = content.replace(
    /(\]\()(\/images\/[^)\s]+)([\s)])/g,
    (_match, open, url, close) => `${open}${rewriteUrl(url)}${close}`,
  );

  // 2. HTML attributes: src="/images/..." or href="/images/..."
  updated = updated.replace(
    /((?:src|href)=["'])(\/images\/[^"']+)(["'])/g,
    (_match, open, url, close) => `${open}${rewriteUrl(url)}${close}`,
  );

  // 3. YAML frontmatter values pointing directly to /images/...
  updated = updated.replace(
    /^---\r?\n[\s\S]*?\r?\n---/,
    (frontmatter) =>
      frontmatter.replace(
        /^([ \t]*[A-Za-z0-9_-]+:[ \t]*["']?)(\/images\/[^"'\s]+)(["']?[ \t]*)$/gm,
        (_match, open, url, close) => `${open}${rewriteUrl(url)}${close}`,
      ),
  );

  return { updated, replacements };
}

function findRemainingReferences(targetUrlSet) {
  const remaining = new Map();
  const scanFiles = [
    ...walkFiles(SRC_DIR),
    ...walkFiles(PUBLIC_DIR),
  ].filter((file) => TEXT_SCAN_EXTS.has(extname(file).toLowerCase()));

  const refPattern = /\/images\/[^)"'\s<>`]+/g;

  for (const file of scanFiles) {
    const content = readFileSync(file, 'utf8');
    for (const match of content.matchAll(refPattern)) {
      const [rawPath] = splitUrlPathAndSuffix(match[0]);
      let decoded;
      try {
        decoded = decodeURIComponent(rawPath);
      } catch {
        continue;
      }
      if (targetUrlSet.has(decoded)) {
        const list = remaining.get(decoded) ?? [];
        list.push(relative(ROOT_DIR, file).split(sep).join('/'));
        remaining.set(decoded, list);
      }
    }
  }
  return remaining;
}

async function main() {
  const beforeBytes = directoryTotalBytes(IMAGES_DIR);
  const allImageFiles = walkFiles(IMAGES_DIR);

  // Detect stem collisions (e.g. foo.png and foo.jpg in same dir)
  const stemCounts = new Map();
  for (const file of allImageFiles) {
    const ext = extname(file).toLowerCase();
    if (!CONVERTIBLE_EXTS.has(ext)) continue;
    const stem = file.slice(0, -ext.length).toLowerCase();
    stemCounts.set(stem, (stemCounts.get(stem) ?? 0) + 1);
  }

  const converted = [];
  const untouched = [];
  const convertedUrlSet = new Set();

  for (const file of allImageFiles) {
    const ext = extname(file).toLowerCase();
    const urlPath = toPublicUrlPath(file);
    const originalBytes = statSync(file).size;

    if (!CONVERTIBLE_EXTS.has(ext)) {
      untouched.push({ urlPath, reason: `unsupported extension (${ext || 'none'})`, originalBytes });
      continue;
    }

    const stemKey = file.slice(0, -ext.length).toLowerCase();
    if ((stemCounts.get(stemKey) ?? 0) > 1) {
      untouched.push({ urlPath, reason: 'stem collision with another convertible image', originalBytes });
      continue;
    }

    const webpPath = `${file.slice(0, -extname(file).length)}.webp`;
    if (existsSync(webpPath)) {
      untouched.push({ urlPath, reason: 'target .webp already exists', originalBytes });
      continue;
    }

    try {
      const meta = await sharp(file).metadata();
      if ((meta.pages ?? 1) > 1) {
        untouched.push({ urlPath, reason: `animated/multi-page image (${meta.pages} pages)`, originalBytes });
        continue;
      }

      const webpBuffer = await sharp(file)
        .rotate()
        .resize({ width: MAX_WIDTH, withoutEnlargement: true })
        .webp({ quality: WEBP_QUALITY, effort: WEBP_EFFORT })
        .toBuffer();

      if (webpBuffer.length >= originalBytes) {
        untouched.push({
          urlPath,
          reason: `webp not smaller (${webpBuffer.length} >= ${originalBytes})`,
          originalBytes,
          candidateWebpBytes: webpBuffer.length,
        });
        continue;
      }

      if (!DRY_RUN) {
        writeFileSync(webpPath, webpBuffer);
      }

      converted.push({
        file,
        webpPath,
        urlPath,
        webpUrlPath: toPublicUrlPath(webpPath),
        originalBytes,
        webpBytes: webpBuffer.length,
        savedBytes: originalBytes - webpBuffer.length,
      });
      convertedUrlSet.add(urlPath);
    } catch (error) {
      untouched.push({
        urlPath,
        reason: `conversion failed: ${error instanceof Error ? error.message : String(error)}`,
        originalBytes,
      });
    }
  }

  // Update references in src/content/posts/*.md
  const postFiles = walkFiles(POSTS_DIR).filter((file) => extname(file).toLowerCase() === '.md');
  let totalReferenceReplacements = 0;
  const updatedPosts = [];

  for (const postFile of postFiles) {
    const source = readFileSync(postFile, 'utf8');
    const { updated, replacements } = rewritePostReferences(source, convertedUrlSet);
    if (replacements > 0 && updated !== source) {
      if (!DRY_RUN) {
        writeFileSync(postFile, updated, 'utf8');
      }
      totalReferenceReplacements += replacements;
      updatedPosts.push({
        file: relative(ROOT_DIR, postFile).split(sep).join('/'),
        replacements,
      });
    }
  }

  // Verify no remaining references in src/ or public/ before removing originals
  const remainingRefs = DRY_RUN ? new Map() : findRemainingReferences(convertedUrlSet);
  let removedOriginals = 0;
  const retainedOriginals = [];

  for (const item of converted) {
    const stillReferencedIn = remainingRefs.get(item.urlPath);
    if (stillReferencedIn && stillReferencedIn.length > 0) {
      retainedOriginals.push({ urlPath: item.urlPath, stillReferencedIn });
      continue;
    }
    if (!DRY_RUN) {
      unlinkSync(item.file);
    }
    removedOriginals += 1;
  }

  const afterBytes = DRY_RUN
    ? beforeBytes - converted.reduce((sum, item) => sum + item.savedBytes, 0)
    : directoryTotalBytes(IMAGES_DIR);

  const summary = {
    dryRun: DRY_RUN,
    beforeBytes,
    afterBytes,
    savedBytes: beforeBytes - afterBytes,
    savedPercent: beforeBytes > 0 ? Number((((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(2)) : 0,
    totalScanned: allImageFiles.length,
    convertedCount: converted.length,
    untouchedCount: untouched.length,
    updatedPostCount: updatedPosts.length,
    totalReferenceReplacements,
    removedOriginals,
    retainedOriginals,
    untouched,
  };

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
