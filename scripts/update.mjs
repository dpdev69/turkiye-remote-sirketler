// Rebuilds README.md and data/companies.json from Göçmeden's open data (https://gocmeden.hellobasalt.dev/veri/).
// Companies stay in data/companies.json after their last open job closes, so the list also records who has hired
// from Türkiye before. No dependencies; Node 20+.
import fs from 'node:fs';
const SITE = 'https://gocmeden.hellobasalt.dev';
const WORKER = 'https://gocmeden.hellobasalt.workers.dev';
// The hellobasalt.dev zone runs Bot Fight Mode, which answers GitHub's runners with 403, so the same Worker is read
// through its workers.dev hostname first. Links in the output still point to the main domain.
async function fetchJson(urls) {
  for (const url of urls) {
    const res = await fetch(url, {headers: {'User-Agent': 'turkiye-remote-sirketler'}}).catch(e => ({ok: false, status: e.message}));
    if (res.ok) return res.json();
    console.log(`${url}: HTTP ${res.status}`);
  }
  return null;
}

const now = await fetchJson(process.env.SOURCE ? [process.env.SOURCE] : [`${WORKER}/veri/v1/companies.json`, `${SITE}/veri/v1/companies.json`]);
if (!now) throw new Error('companies.json could not be read from any source');
const stats = await fetchJson([`${WORKER}/veri/v1/stats.json`, `${SITE}/veri/v1/stats.json`]);

const day = now.generated.slice(0, 10);
const FILE = 'data/companies.json';
const past = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {companies: {}};
const all = past.companies;
for (const c of Object.values(all)) { c.open = 0; c.eu = 0; c.roles = {}; c.jobs = []; }
for (const c of now.companies) {
  const prev = all[c.name] || {};
  all[c.name] = {name: c.name, open: c.open, eu: c.eu, roles: c.roles, jobs: c.jobs,
    first_seen: [prev.first_seen, c.first_seen].filter(Boolean).sort()[0] || day, last_seen: day};
}
fs.mkdirSync('data', {recursive: true});
fs.writeFileSync(FILE, JSON.stringify({updated: day, source: `${SITE}/veri/`, licence: now.licence, companies: all}, null, 1) + '\n');

const md = s => String(s).replace(/([|\\[\]])/g, '\\$1');
const slugOf = s => String(s).toLowerCase().replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u').normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const list = Object.values(all);
const active = list.filter(c => c.open + c.eu > 0).sort((a, b) => b.open - a.open || b.eu - a.eu || a.name.localeCompare(b.name, 'tr'));
const before = list.filter(c => c.open + c.eu === 0).sort((a, b) => b.last_seen.localeCompare(a.last_seen) || a.name.localeCompare(b.name, 'tr'));
const open = active.reduce((n, c) => n + c.open, 0), eu = active.reduce((n, c) => n + c.eu, 0);
const roles = c => Object.entries(c.roles).sort((a, b) => b[1] - a[1]).map(([r]) => r).join(', ');
const coCell = c => (c.open + c.eu >= 2 ? `[${md(c.name)}](${SITE}/sirketler/${slugOf(c.name)}/)` : md(c.name));
const jobs = c => c.jobs.slice(0, 4).map(j => `[${md(j.title)}](${j.url})${j.eligibility === 'eu' ? ' (AB)' : ''}`).join('<br>') + (c.jobs.length > 4 ? `<br>[+${c.jobs.length - 4} ilan](${SITE}/sirketler/${slugOf(c.name)}/)` : '');
const closedLine = stats?.scanned?.postings
  ? `"Remote" yazan yurt dışı teknoloji ilanlarının büyük bölümü Türkiye'ye kapalı (${day} itibarıyla okunan ${stats.scanned.postings} ilanın ${stats.scanned.closed} tanesi, %${(stats.scanned.closed_share * 100).toFixed(1)}): ABD ikameti, AB çalışma izni veya ülke kısıtları. Göçmeden her ilanın metnini okuyup Türkiye'den başvurulabilir mi diye etiketler ve kararı veren cümleyi ilandan alıntılar.`
  : `"Remote" yazan yurt dışı teknoloji ilanlarının büyük bölümü ABD ikameti, AB çalışma izni veya ülke kısıtları nedeniyle Türkiye'ye kapalı. Göçmeden her ilanın metnini okuyup Türkiye'den başvurulabilir mi diye etiketler ve kararı veren cümleyi ilandan alıntılar.`;

const readme = `# Türkiye'den işe alan remote şirketler

Türkiye'de yaşarken başvurabileceğin, şu an açık remote yazılım ilanı olan yabancı şirketler. Liste her sabah [Göçmeden](${SITE}/)'in açık verisinden kendiliğinden güncellenir.

**Son güncelleme: ${day}** · ${active.length} şirket · Türkiye'ye açık ${open} ilan · Türkiye'yi kapsayıp kapsamadığı belirsiz AB/EMEA ilanı ${eu}

${closedLine} Gerekçe ve alıntı her ilanın Göçmeden sayfasında; tüm şirket dosyaları [gocmeden.hellobasalt.dev/sirketler/](${SITE}/sirketler/) adresinde.

## Hızlı bağlantılar (ücretsiz, kayıtsız)

- **İlanlar ve filtreler:** [Tüm remote ilanlar](${SITE}/ilanlar/) · [Teknolojilere göre (22 stack)](${SITE}/teknolojiler/) · [Vize & Relocation (12 ülke)](${SITE}/vize-destekli/) · [Junior ve staj](${SITE}/remote-junior-staj-ilanlari/) · [Şehir kariyer rehberleri (12 şehir)](${SITE}/sehirler/)
- **8 tarayıcı içi kariyer ve maaş aracı (CV sunucuda saklanmaz):** [Dolar/Euro Net TL ve EOR hesaplayıcı](${SITE}/maas-hesaplayici/) · [2026-2027 brüt-net maaş](${SITE}/araclar/brut-net-maas/) · [Kıdem-ihbar tazminatı](${SITE}/araclar/kidem-ihbar-tazminati/) · [ATS CV analizi](${SITE}/araclar/cv-ats-kontrol/) · [Avrupa vize maaş eşiği](${SITE}/araclar/vize-esik-hesaplayici/) · [Tüm 8 araç](${SITE}/araclar/)
- **Rehberler ve açık veri:** [60+ kariyer, vergi, mülakat ve vize rehberi](${SITE}/rehber/) · [Günün piyasa rakamları (CC BY 4.0)](${SITE}/rakamlar/) · [English Hub: Remote Jobs in Türkiye](${SITE}/en/)

## Şu an ilanı olan şirketler

| Şirket | Türkiye'ye açık | AB (belirsiz) | Roller | İlanlar |
|---|---:|---:|---|---|
${active.map(c => `| ${coCell(c)} | ${c.open} | ${c.eu} | ${md(roles(c))} | ${jobs(c)} |`).join('\n')}
${before.length ? `
## Daha önce listede olan şirketler

Şu an Türkiye'ye açık ya da AB odaklı ilanları yok; son ilanlarını gördüğümüz gün yazıyor.

| Şirket | Son görülme | İlk görülme |
|---|---|---|
${before.map(c => `| ${md(c.name)} | ${c.last_seen} | ${c.first_seen} |`).join('\n')}
` : ''}
## Veri

- Liste: [data/companies.json](data/companies.json), her gün aynı dosya güncellenir; geçmiş commit'lerde.
- Ham veri ve alanların açıklaması: [gocmeden.hellobasalt.dev/veri/](${SITE}/veri/)
- Etiketler ilan metnine bakılarak verilir ve hatalı olabilir; bağlayıcı olan şirketin kendi ilanıdır. Hata görürsen issue aç ya da support@hellobasalt.dev'e yaz.
- Bir şirketi eklemek için issue aç: kariyer sayfası okunabilir bir ATS'deyse (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters) Göçmeden'in taramasına eklenir.

Lisans: veri ${now.licence}. Kod MIT. Göçmeden bir [Basalt](https://hellobasalt.dev/) ürünüdür.
`;
fs.writeFileSync('README.md', readme);
console.log(`${day}: ${active.length} companies with jobs, ${before.length} earlier, ${open} open, ${eu} EU`);
