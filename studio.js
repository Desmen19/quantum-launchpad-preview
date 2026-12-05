const $ = selector => document.querySelector(selector);
const records = [
  { name: 'Meridian', ticker: 'MRDN', mark: '∿', signature: 'Valid', note: 'This example shows a valid creator signature and a matching finalized issuance.' },
  { name: 'Vector Field', ticker: 'VECT', mark: '⌁', signature: 'Valid', note: 'This example shows how a signed receipt can be matched to the memo in a Pump.fun issuance transaction.' },
  { name: 'Parallax', ticker: 'PRLX', mark: '⋈', signature: 'Unavailable', note: 'This example has no creator receipt available for independent signature verification.' },
];
const draft = { name: '', ticker: '', description: '', image: '', website: '', twitter: '', telegram: '', devBuy: '' };
let picture = null;
const linkLabels = { website: 'Website', twitter: 'X / Twitter', telegram: 'Telegram' };
function buyLabel() {
  return Number(draft.devBuy) > 0 ? draft.devBuy.trim() + ' SOL' : 'None';
}
let step = 0;
let complete = false;
let lastPage = '';
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const facts = items => '<dl>' + items.map(([key, value]) => '<div><dt>' + escapeHtml(key) + '</dt><dd>' + escapeHtml(value) + '</dd></div>').join('') + '</dl>';

function renderRows() {
  const query = $('#search').value.trim().toLowerCase();
  const matching = records.filter(record => (record.name + ' ' + record.ticker).toLowerCase().includes(query));
  $('#rows').innerHTML = matching.map(record => {
    const index = records.indexOf(record);
    return '<div class="row"><div class="cell-token"><span class="token-art art-' + index + '" aria-hidden="true">' + record.mark + '</span><div><strong>' + record.name + '</strong><small>' + record.ticker + '</small></div></div><span class="state ' + (index === 2 ? 'missing' : '') + '">' + record.signature + '</span><span class="venue">Pump.fun</span><a class="receipt-btn" href="#coin/' + record.ticker.toLowerCase() + '" aria-label="Inspect ' + record.name + ' sample coin">Inspect</a></div>';
  }).join('') || '<p class="empty" role="status">No sample launches match this search.</p>';
}
$('#search').addEventListener('input', renderRows);
function preview() {
  scheduleFingerprint();
  $('#preview-name').textContent = draft.name.trim() || 'Untitled token';
  $('#preview-ticker').textContent = draft.ticker || 'TICKER';
  $('#preview-buy').textContent = buyLabel();
  $('#preview-picture').hidden = !picture;
  $('#preview-placeholder').hidden = !!picture;
  if (picture && $('#preview-picture').getAttribute('src') !== picture.data) $('#preview-picture').src = picture.data;
  if (!picture) $('#preview-picture').removeAttribute('src');
}
function metadataManifest() {
  const image = picture?.data || draft.image.trim();
  const metadata = { name: draft.name.trim(), symbol: draft.ticker.trim(), description: draft.description.trim() };
  if (image) metadata.image = image;
  for (const key of Object.keys(linkLabels)) if (draft[key].trim()) metadata[key] = draft[key].trim();
  return metadata;
}
async function readPicture(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) throw new Error('Choose a PNG, JPEG or WebP image up to 4 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return {name:file.name, data:canvas.toDataURL('image/webp', .88)};
  } finally { URL.revokeObjectURL(url); }
}
function publicUrl(value) {
  try {
    const url = new URL(value);
    return /^(https|ipfs):\/\//i.test(value) && !/[\s\\]/.test(value) && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}
function manifestBytes(metadata) {
  return new TextEncoder().encode(JSON.stringify(metadata, null, 2) + '\n');
}
function downloadManifest(metadata) {
  const blob = new Blob([manifestBytes(metadata)], {type: 'application/json'});
  const href = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {href, download: 'token-metadata.json'});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
async function fingerprint(metadata) {
  const digest = await crypto.subtle.digest('SHA-256', manifestBytes(metadata));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
}
let hashTimer, hashRevision = 0;
function scheduleFingerprint() {
  clearTimeout(hashTimer);
  const revision = ++hashRevision;
  const output = $('#draft-fingerprint');
  if (!draft.name.trim() || !draft.ticker || step !== 0) { output.textContent = '—'; return; }
  output.textContent = 'Calculating…';
  hashTimer = setTimeout(async () => {
    try {
      const hash = await fingerprint(metadataManifest());
      if (revision === hashRevision) output.textContent = hash.slice(0,12) + '…';
    } catch { if (revision === hashRevision) output.textContent = 'Unavailable'; }
  }, 180);
}
function snapshotHash(metadata, buy) {
  return '#coin/draft/' + encodeURIComponent(JSON.stringify({v:1, metadata, buy}));
}
function readSnapshot(encoded) {
  if (encoded.length > 2300000) throw Error();
  const {v, metadata:m, buy} = JSON.parse(decodeURIComponent(encoded));
  if (v !== 1 || !m || typeof m.name !== 'string' || !m.name.trim() || m.name.length > 32 ||
    typeof m.symbol !== 'string' || !/^[A-Za-z0-9]{1,10}$/.test(m.symbol) ||
    typeof m.description !== 'string' || m.description.length > 600 ||
    typeof buy !== 'string' || !/^(None|(?:\d+(?:\.\d{1,9})?|\.\d{1,9}) SOL)$/.test(buy)) throw Error();
  const metadata = {name:m.name, symbol:m.symbol, description:m.description};
  if (m.image) {
    if (typeof m.image !== 'string' || !(publicUrl(m.image) || /^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(m.image))) throw Error();
    metadata.image = m.image;
  }
  for (const key of Object.keys(linkLabels)) {
    if (!m[key]) continue;
    if (typeof m[key] !== 'string' || !/^https:/i.test(m[key]) || !publicUrl(m[key])) throw Error();
    metadata[key] = m[key];
  }
  return {metadata, buy};
}
function openCoin(id) {
  const panel = $('#coin');
  try {
    if (id.startsWith('draft/')) {
      const {metadata, buy} = readSnapshot(id.slice(6));
      renderCoin(panel, metadata, {buy});
      document.title = metadata.name + ' · Shared coin preview';
    } else {
      const sample = records.find(item => item.ticker.toLowerCase() === id);
      if (!sample) throw Error();
      renderCoin(panel, {name:sample.name,symbol:sample.ticker,description:sample.note}, {sample, buy:'None'});
      document.title = sample.name + ' · Sample coin';
    }
  } catch {
    panel.innerHTML = '<h1>Coin page unavailable</h1><p>This link is incomplete or unrecognized.</p><a class="text-link" href="#registry">Browse the launch index</a>';
  }
}
function renderCoin(panel, metadata, {buy, sample, preview = false}) {
  const label = sample ? 'Sample registry record' : preview ? 'Final coin preview' : 'Shared coin preview';
  const art = metadata.image?.startsWith('ipfs://') ? 'https://ipfs.io/ipfs/' + metadata.image.slice(7).replace(/^ipfs\//,'') : metadata.image;
  const socials = Object.entries(linkLabels).filter(([key]) => metadata[key]).map(([key,title]) =>
    '<a class="text-link" rel="noreferrer" target="_blank" href="' + escapeHtml(metadata[key]) + '">' + title + '</a>').join('');
  panel.innerHTML = (preview ? '' : '<a href="#registry" class="text-link">Back to launch index</a>') +
    '<article class="coin-sheet"><div class="eyebrow">' + label + '</div><div class="coin-identity"><span class="token-art large">' + (sample?.mark || '∿') + '</span><div><h2>' + escapeHtml(metadata.name) + '</h2><code>$' + escapeHtml(metadata.symbol) + '</code></div></div>' +
    '<p class="coin-description">' + escapeHtml(metadata.description) + '</p><div class="coin-links">' + socials + '</div>' +
    facts([['Launch venue','Pump.fun · Solana devnet'],['Simulated dev buy',buy],['Creator receipt',sample ? 'Example · ' + sample.signature : 'Unsigned preview'],['Issuance','No on-chain transaction']]) +
    '<section class="print-box"><h3>Manifest fingerprint</h3><p>SHA-256 of the downloaded token-metadata.json file.</p><code class="full-print" aria-live="polite">Calculating…</code><div class="actions"><button type="button" class="secondary copy-print" disabled>Copy fingerprint</button><button type="button" class="secondary download-json">Download metadata JSON</button></div></section>' +
    '<div class="actions"><button type="button" class="secondary copy-coin">Copy share link</button></div><small class="share-note">Anyone with the link can view this ' + (sample ? 'sample record.' : 'snapshot, including its artwork and links.') + '</small><div class="copy-result" role="status"></div></article>';
  if (art) {
    const img = new Image();
    img.className = 'coin-portrait'; img.alt = metadata.name + ' artwork'; img.referrerPolicy = 'no-referrer';
    img.onload = () => { if (placeholder.isConnected) placeholder.replaceWith(img); };
    const placeholder = panel.querySelector('.token-art');
    img.src = art;
  }
  const out = panel.querySelector('.full-print');
  const copyPrint = panel.querySelector('.copy-print');
  const feedback = panel.querySelector('.copy-result');
  async function copy(value, message) {
    try { await navigator.clipboard.writeText(value); feedback.textContent = message; }
    catch {
      const input = document.createElement('textarea');
      input.setAttribute('aria-label','Text to copy'); input.readOnly = true; input.value = value;
      feedback.replaceChildren('Select and copy the text below.', input); input.select();
    }
  }
  fingerprint(metadata).then(hash => {
    out.textContent = hash; copyPrint.disabled = false;
    copyPrint.onclick = () => copy(hash,'Fingerprint copied.');
  }).catch(() => {out.textContent = 'Fingerprint unavailable in this browser.';});
  panel.querySelector('.download-json').onclick = () => downloadManifest(metadata);
  panel.querySelector('.copy-coin').onclick = () => {
    const url = new URL(location.href); url.search = '';
    url.hash = sample ? '#coin/' + sample.ticker.toLowerCase() : snapshotHash(metadata,buy);
    copy(url.href,'Coin page link copied.');
  };
}
function renderStep(focus) {
  document.querySelectorAll('.steps li').forEach((node, i) => {
    node.classList.toggle('current', i === step);
    if (i === step) node.setAttribute('aria-current', 'step'); else node.removeAttribute('aria-current');
  });
  const panel = $('#editor');
  $('#launch').classList.toggle('full-preview', step === 1 || complete);
  if (complete) {
    panel.innerHTML = '<div class="eyebrow">Preview complete</div><h2>Launch walkthrough complete.</h2><p>Your draft reached the end of the simulated signing flow. No transaction was submitted.</p><div class="actions"><a class="primary" id="open-snapshot">Open shareable coin page</a><button id="restart" class="secondary">Start another draft</button></div>';
    $('#open-snapshot').href = snapshotHash(metadataManifest(), buyLabel());
    $('#restart').onclick = () => { Object.keys(draft).forEach(key => draft[key] = ''); picture = null; complete = false; step = 0; renderStep(true); };
  } else if (step === 0) {
    panel.innerHTML = `
      <h2>Coin information</h2>
      <form>
        <div class="pair">
          <label>Coin name<input name="name" required maxlength="32" placeholder="Meridian"></label>
          <label>Ticker symbol<input name="ticker" required maxlength="10" pattern="[A-Za-z0-9]+" placeholder="MRDN"></label>
        </div>
        <label>Description<textarea name="description" maxlength="600" rows="4" placeholder="What should people know about your coin?"></textarea></label>
        <label>Upload coin picture<input name="picture" type="file" accept="image/png,image/jpeg,image/webp"><small>PNG, JPEG or WebP up to 4 MB. The downloaded preview metadata embeds your picture.</small></label>
        <div id="picture-status" role="status"></div><button type="button" class="secondary" id="remove-picture" hidden>Remove picture</button>
        <label id="artwork-link">Or use an artwork URL<input name="image" placeholder="https://… or ipfs://…"></label>
        <fieldset><legend>Links (optional)</legend>
          <label>Website<input name="website" inputmode="url" placeholder="https://yourproject.com"></label>
          <label>X / Twitter<input name="twitter" inputmode="url" placeholder="https://x.com/yourproject"></label>
          <label>Telegram<input name="telegram" inputmode="url" placeholder="https://t.me/yourproject"></label>
        </fieldset>
        <label>Dev buy (SOL, optional)<input name="devBuy" inputmode="decimal" placeholder="0.00"><small>Amount the creator would spend at launch. Leave blank for no buy. This preview simulates the purchase.</small></label>
        <div class="actions">
          <button class="primary" type="submit">Preview coin page</button>
          <button class="secondary" type="button" id="sample">Use sample</button>
        </div>
      </form>`;
    const form = panel.querySelector('form');
    const picker = form.elements.namedItem('picture');
    const review = form.querySelector('[type=submit]');
    const pictureStatus = $('#picture-status');
    const removePicture = $('#remove-picture');
    const artworkLink = $('#artwork-link');
    function updatePicture() {
      removePicture.hidden = !picture;
      artworkLink.hidden = !!picture;
      pictureStatus.textContent = picture ? picture.name : '';
      preview();
    }
    updatePicture();
    removePicture.onclick = () => { picture = null; picker.value = ''; updatePicture(); };
    picker.onchange = async () => {
      const file = picker.files[0];
      if (!file) return;
      picker.disabled = review.disabled = removePicture.disabled = true;
      pictureStatus.textContent = 'Preparing picture…';
      try {
        const result = await readPicture(file);
        if (!form.isConnected) return;
        picture = result;
        draft.image = form.elements.namedItem('image').value = '';
        form.elements.namedItem('image').setCustomValidity('');
        updatePicture();
      } catch (error) {
        picker.value = '';
        pictureStatus.textContent = error instanceof DOMException ? 'Could not read that image. Choose another picture.' : error.message;
      } finally { picker.disabled = review.disabled = removePicture.disabled = false; }
    };
    for (const key of Object.keys(draft)) {
      const input = form.elements.namedItem(key);
      input.value = draft[key];
      input.oninput = () => { input.setCustomValidity(''); if (key === 'ticker') input.value = input.value.toUpperCase(); draft[key] = input.value; preview(); };
    }
    $('#sample').onclick = () => { Object.assign(draft, {name:'Meridian', ticker:'MRDN', description:'A sample launch for exploring creator receipts.'}); renderStep(false); };
    form.onsubmit = event => {
      event.preventDefault();
      if (review.disabled) return;
      for (const key of Object.keys(linkLabels)) {
        const value = draft[key].trim();
        form.elements.namedItem(key).setCustomValidity(value && !(publicUrl(value) && /^https:/i.test(value)) ? 'Enter a full HTTPS link.' : '');
      }
      const amount = draft.devBuy.trim();
      const validAmount = /^(?:\d+(?:\.\d{1,9})?|\.\d{1,9})$/.test(amount);
      form.elements.namedItem('devBuy').setCustomValidity(amount && !validAmount ? 'Enter zero or a positive SOL amount with up to nine decimal places.' : '');
      const image = draft.image.trim();
      form.elements.namedItem('image').setCustomValidity(image && !publicUrl(image) ? 'Enter a public HTTPS or IPFS artwork address.' : '');
      form.elements.namedItem('name').setCustomValidity(draft.name.trim() ? '' : 'Enter a coin name.');
      if (!form.reportValidity()) return;
      step = 1; renderStep(true);
    };
  } else {
    renderCoin(panel, metadataManifest(), { buy: buyLabel(), preview: true });
    const confirm = document.createElement('form');
    confirm.className = 'confirm-preview';
    confirm.innerHTML = '<label class="check"><input type="checkbox" required>Use the sample signed receipt for this simulation</label><div class="actions"><button class="primary" type="submit">Simulate launch</button><button class="secondary" type="button" id="back">Edit coin information</button></div>';
    panel.append(confirm);
    $('#back').onclick = () => { step = 0; renderStep(true); };
    confirm.onsubmit = event => { event.preventDefault(); complete = true; renderStep(true); };
  }
  preview();
  if (focus) { const heading = panel.querySelector('h2'); heading.tabIndex = -1; heading.focus(); }
}
function route() {
  const raw = location.hash.slice(1);
  const page = raw.startsWith('coin/') ? 'coin' : ['launch','registry','guide'].includes(raw) ? raw : 'home';
  $('#home').hidden = page === 'launch' || page === 'coin'; $('#coin').hidden = page !== 'coin'; $('#launch').hidden = page !== 'launch';
  document.querySelectorAll('nav a').forEach(a => {
    if (a.hash === '#' + page) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  });
  document.title = 'Post-quantum Launchpad · Design preview';
  if (page === 'coin') openCoin(raw.slice(5));
  if (page === 'launch') renderStep(false);
  if (page === 'guide' || page === 'registry') { const section = document.getElementById(page); section.scrollIntoView(); section.focus({preventScroll:true}); }
  else { window.scrollTo(0,0); if (lastPage) $('#content').focus({preventScroll:true}); }
  lastPage = page;
}
window.addEventListener('hashchange', route);
renderRows();
route();

// Draw a Gaussian-windowed carrier sampled across a projected time axis.
function drawWave() {
  const canvas = $('#wave');
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr,dpr);
  const phase = Number($('#phase').value) / 50;
  $('#phase-value').textContent = phase.toFixed(2) + 'π';
  const project = (x,t,z) => [width*(.22 + x*.64 - t*.17), height*(.46 + t*.49 - x*.24 - z*.38)];
  const line = (a,b) => {ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();};
  ctx.strokeStyle='#38424b';ctx.lineWidth=.65;
  for(let i=0;i<=10;i++) {line(project(i/10,0,0),project(i/10,1,0));line(project(0,i/10,0),project(1,i/10,0));}
  for(let i=0;i<=85;i++) {
    const t=i/85; const points=[];
    for(let j=0;j<=160;j++){
      const x=j/160, dx=x-.52-.13*Math.sin(t*4.1+phase*.5);
      const z=Math.exp(-13*dx*dx - 2.7*(t-.46)**2)*Math.cos(dx*15.3 + t*4.7 + phase*Math.PI);
      points.push(project(x,t,z));
    }
    ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);
    ctx.strokeStyle='hsla('+(26+17*t)+', '+(40+40*t)+'%, '+(42+33*Math.sin(t*Math.PI))+ '%, '+(.33+.57*Math.sin(t*Math.PI))+')';
    ctx.lineWidth=i%8===0?1.5:.82;ctx.stroke();
  }
  ctx.font='11px Consolas, monospace';ctx.fillStyle='#9da8b1';
  ctx.fillText('x',width*.71,height*.83);ctx.fillText('t',width*.87,height*.23);
}
$('#phase').addEventListener('input',drawWave);
new ResizeObserver(drawWave).observe($('#wave'));
drawWave();
