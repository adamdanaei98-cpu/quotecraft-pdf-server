const express = require('express');
const puppeteer = require('puppeteer');
const app = express();
app.use(express.json());

app.get('/', (req, res) => res.json({ status: 'ok', service: 'QuoteCraft PDF Server' }));

app.post('/generate-pdf', async (req, res) => {
  const { url, cookie } = req.body;
  if (!url) return res.status(400).json({ error: 'Missing url' });

  let browser;
  try {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
    const page = await browser.newPage();

    // Set auth cookie before navigation
    if (cookie) {
      const parsedUrl = new URL(url);
      const parts = cookie.split('=');
      if (parts.length >= 2) {
        await page.setCookie({
          name: parts[0],
          value: parts.slice(1).join('='),
          domain: parsedUrl.hostname,
          path: '/',
          httpOnly: true,
          secure: parsedUrl.protocol === 'https:',
          sameSite: 'Lax',
        });
      }
    }

    // Navigate
    console.log('Navigating to:', url);
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });

    // Check if we landed on login page (auth failed)
    const pageUrl = page.url();
    if (pageUrl.includes('/login')) {
      console.error('Auth failed - redirected to login. Cookie may be invalid.');
      await browser.close();
      return res.status(401).json({ error: 'Authentication failed - redirected to login page' });
    }

    // Wait for content to render
    await page.waitForSelector('.pdf-doc', { timeout: 10000 }).catch(() => {
      console.log('Warning: .pdf-doc selector not found, proceeding anyway');
    });

    // Hide non-print elements
    await page.evaluate(() => {
      document.querySelectorAll('.no-print').forEach(el => el.style.display = 'none');
      document.body.style.background = '#fff';
      // Remove shadow and margins from pdf-doc containers
      document.querySelectorAll('.pdf-doc').forEach(el => {
        el.style.boxShadow = 'none';
        el.style.margin = '0 auto';
        el.style.width = '100%';
      });
    });

    // Extra wait for images
    await new Promise(r => setTimeout(r, 1500));

    const pdf = await page.pdf({
      format: 'letter',
      printBackground: true,
      margin: { top: '12mm', bottom: '18mm', left: '15mm', right: '15mm' },
    });

    await browser.close();
    console.log('PDF generated successfully, size:', pdf.length, 'bytes');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="proposal.pdf"');
    res.send(pdf);
  } catch (e) {
    console.error('PDF generation error:', e.message);
    if (browser) await browser.close().catch(() => {});
    res.status(500).json({ error: e.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`PDF server running on port ${PORT}`));
