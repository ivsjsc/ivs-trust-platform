# QRVerified PDF Export - Docker Build & Smoke Test Guide

## Prerequisites
- Docker Desktop must be running
- PowerShell 7+ available
- Working directory: `D:\IVS\Apps\DEVELOPER\ivs-trust-platform`

## Quick Start (Automated)

```powershell
cd D:\IVS\Apps\DEVELOPER\ivs-trust-platform
.\scripts\test-puppeteer-smoke.ps1
```

This script will:
1. Build Docker image from Dockerfile.cloudrun
2. Run Chromium pre-checks (which chromium, chromium --version, env vars)
3. Execute Puppeteer smoke test
4. Verify PDF output starts with `%PDF-`
5. Report success or failure

## Manual Execution Steps

### Step 1: Verify Docker is Running
```powershell
docker info
# Should show Server Version and other details
```

### Step 2: Build Docker Image
```powershell
cd D:\IVS\Apps\DEVELOPER\ivs-trust-platform
docker build -f Dockerfile.cloudrun -t ivs-trust-api:qr-pdf-test .
```

**Expected output:**
```
[+] Building XX.Xs (XX/XX)
 => [internal] load build definition from Dockerfile.cloudrun
 => [build 1/8] FROM node:22-bookworm-slim
 => [build 2/8] WORKDIR /app
 => [build 3/8] ENV PUPPETEER_SKIP_DOWNLOAD=true
 => ...
 => [runtime 5/6] RUN apt-get update && apt-get install -y chromium ...
 => exporting to image
 => => naming to docker.io/library/ivs-trust-api:qr-pdf-test
```

### Step 3: Verify Chromium Installation
```powershell
# Check if Chromium is installed
docker run --rm ivs-trust-api:qr-pdf-test which chromium
# Expected: /usr/bin/chromium

# Check Chromium version
docker run --rm ivs-trust-api:qr-pdf-test chromium --version
# Expected: Chromium XX.X.XXXX.XXX

# Check environment variable
docker run --rm ivs-trust-api:qr-pdf-test printenv PUPPETEER_EXECUTABLE_PATH
# Expected: /usr/bin/chromium
```

### Step 4: Run Puppeteer Smoke Test

**Option A: Using automated script**
```powershell
.\scripts\test-puppeteer-smoke.ps1
```

**Option B: Manual execution**
```powershell
# Create smoke test file in container
$smokeTest = @'
const { execSync } = require('child_process');
const puppeteer = require('puppeteer');

(async () => {
  try {
    console.log('=== Chromium Pre-checks ===');
    const whichChromium = execSync('which chromium', { encoding: 'utf-8' }).trim();
    console.log(`✅ which chromium: ${whichChromium}`);
    
    const chromiumVersion = execSync('chromium --version', { encoding: 'utf-8' }).trim();
    console.log(`✅ chromium --version: ${chromiumVersion}`);
    
    console.log(`✅ PUPPETEER_EXECUTABLE_PATH: ${process.env.PUPPETEER_EXECUTABLE_PATH}`);
    
    console.log('\n=== Puppeteer Launch ===');
    const browser = await puppeteer.launch({
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-first-run', '--no-zygote']
    });
    console.log('✅ Puppeteer launched successfully');
    
    const page = await browser.newPage();
    await page.setContent('<h1>Test</h1>', { waitUntil: 'networkidle0', timeout: 30000 });
    
    const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
    await browser.close();
    
    const header = pdfBuffer.toString('ascii', 0, 5);
    console.log(`\nPDF header: ${header}`);
    console.log(`PDF size: ${pdfBuffer.length} bytes`);
    
    if (header === '%PDF-') {
      console.log('✅ SUCCESS: Valid PDF generated');
      process.exit(0);
    } else {
      console.error('❌ FAIL: Invalid PDF header');
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ FAIL:', error.message);
    process.exit(1);
  }
})();
'@

$smokeTest | docker run --rm -i ivs-trust-api:qr-pdf-test sh -c "cat > /tmp/smoke-test.js"
docker run --rm ivs-trust-api:qr-pdf-test node /tmp/smoke-test.js
```

### Step 5: Verify Results

**Expected SUCCESS output:**
```
=== Chromium Pre-checks ===
✅ which chromium: /usr/bin/chromium
✅ chromium --version: Chromium 120.0.6099.224
✅ PUPPETEER_EXECUTABLE_PATH: /usr/bin/chromium

=== Puppeteer Launch ===
✅ Puppeteer launched successfully

=== PDF Generation ===
✅ PDF header: %PDF-
✅ PDF size: 12345 bytes (12.06 KB)

=== Test Summary ===
✅ All checks passed
```

**Expected FAIL output (example):**
```
❌ FAIL: Failed to launch the browser process!
/usr/bin/chromium: error while loading shared libraries: libnss3.so
```

## Troubleshooting

### Issue: Docker build fails at apt-get install
**Solution:** Check internet connection, retry build. Bookworm packages may be temporarily unavailable.

### Issue: `which chromium` returns nothing
**Solution:** Chromium not installed. Verify Dockerfile.cloudrun has the apt-get install command.

### Issue: Puppeteer fails with "error while loading shared libraries"
**Solution:** Missing runtime library. Add the missing library to Dockerfile.cloudrun apt-get install command.

### Issue: PDF header is not `%PDF-`
**Solution:** Puppeteer did not generate PDF correctly. Check page.pdf() call and HTML content.

## Success Criteria

All of the following must be true:
- ✅ Docker build completes without errors
- ✅ `which chromium` returns `/usr/bin/chromium`
- ✅ `chromium --version` shows version number
- ✅ `PUPPETEER_EXECUTABLE_PATH` is set to `/usr/bin/chromium`
- ✅ Puppeteer launches without errors
- ✅ PDF generated with header starting with `%PDF-`
- ✅ PDF size > 0 bytes

## Next Steps After Success

1. Deploy to Cloud Run:
```powershell
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/ivs-trust-api
gcloud run deploy ivs-trust-api --image gcr.io/YOUR_PROJECT_ID/ivs-trust-api --region YOUR_REGION
```

2. Runtime verification:
```powershell
# Test PDF export endpoint
$headers = @{
    "Authorization" = "Bearer YOUR_TOKEN"
    "Accept" = "application/pdf"
}
Invoke-WebRequest -Uri "https://api.acfmart.vn/v1/sellers/me/qr-batches/BATCH_ID/print-jobs" `
    -Method POST -Headers $headers -ContentType "application/json" `
    -Body '{"preset":"A4"}' -OutFile "test.pdf"
```

3. Commit changes:
```powershell
cd D:\IVS\Apps\DEVELOPER\ivs-trust-platform
git add -A
git commit -m "feat: harden PDF export for Cloud Run with Chromium dependencies"
```

## Notes
- Do NOT deploy if smoke test fails
- Do NOT commit before smoke test passes
- This test does NOT require database or external services
- All tests run in isolated Docker container
