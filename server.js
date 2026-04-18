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

    // Set auth cookie if provided
    if (cookie) {
      const domain = new URL(url).hostname;
      const parts = cookie.split('=');
      if (parts.length >= 2) {
        await page.setCookie({
          name: parts[0],
          value: parts.slice(1).join('='),
          domain,
          path: '/',
        });
      }
    }

    await page.goto(url, { waitUntil: 'networkidle0', timeout: 30000 });

    // Hide non-print elements
    await page.evaluate(() => {
      document.querySelectorAll('.no-print').forEach(el => el.style.display = 'none');
      document.body.style.background = '#fff';
    });

    // Wait a moment for images to load
    await new Promise(r => setTimeout(r, 1000));

    const pdf = await page.pdf({
      format: 'letter',
      printBackground: true,
      margin: { top: '12mm', bottom: '18mm', left: '15mm', right: '15mm' },
    });

    await browser.close();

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
